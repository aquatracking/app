import { test } from '@japa/runner'
import VivariumMember from '#models/vivarium_member'
import limiter from '@adonisjs/limiter/services/main'
import transmit from '@adonisjs/transmit/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { postEntry } from '#tests/helpers/log'
import { expectStatus } from '#tests/helpers/assistants'
import { postReading, vivariumTracking } from '#tests/helpers/measures'
import { plannedUrl, sendForm } from '#tests/helpers/routine'
import { openStream, recordBroadcasts, sendSubscription, settle } from '#tests/helpers/live_updates'

/**
 * The signals of the changes and the subscriptions of the streams
 * (docs/features/16-live-updates.md, "Signal" and "Abonnement").
 */

/**
 * A vivarium of an owner shared with two members, and a user who sees it
 * not.
 */
async function sharedVivarium() {
  const { user: owner, vivarium } = await vivariumTracking(['ph'])
  const member = await UserFactory.create()
  const secondMember = await UserFactory.create()
  const stranger = await UserFactory.create()
  const membership = await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
  await VivariumMember.create({ vivariumId: vivarium.id, userId: secondMember.id })
  return { owner, member, secondMember, stranger, vivarium, membership }
}

test.group('Live updates: signals', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('LIV-10 a change of a shared vivarium is signaled on the channel of the owner and of each member only, with its topic', async ({
    client,
    assert,
  }) => {
    const { owner, member, secondMember, stranger, vivarium } = await sharedVivarium()
    const { broadcasts, stop } = recordBroadcasts()

    await postReading(client, member, vivarium, {
      measuredAt: '2026-01-15T18:00',
      values: { ph: '7.2' },
    })
    await postEntry(client, owner, vivarium, {
      category: 'pruning',
      occurredAt: '2026-01-15T18:00',
    })
    await sendForm(client, owner, 'post', plannedUrl(vivarium), {
      category: 'maintenance',
      task: 'Pump',
    })
    await settle()
    stop()

    const signals = (topic: string) =>
      broadcasts
        .filter(({ payload }) => (payload as { topic: string }).topic === topic)
        .map(({ channel, payload }) => ({ channel, payload }))
        .sort((one, other) => one.channel.localeCompare(other.channel))
    const channels = [`users/${owner.id}`, `users/${member.id}`, `users/${secondMember.id}`].sort()
    for (const topic of ['measures', 'log', 'routine']) {
      assert.deepEqual(
        signals(topic),
        channels.map((channel) => ({ channel, payload: { vivariumId: vivarium.id, topic } })),
        topic
      )
    }
    assert.notInclude(
      broadcasts.map(({ channel }) => channel),
      `users/${stranger.id}`
    )
    assert.lengthOf(broadcasts, 9)
  })

  test('LIV-11 a member removed from the sharing no longer receives the signals of the vivarium', async ({
    client,
    assert,
  }) => {
    const { owner, member, secondMember, vivarium, membership } = await sharedVivarium()
    const removed = await client
      .delete(`/vivariums/${vivarium.id}/members/${membership.id}`)
      .withInertia()
      .header('referer', `/vivariums/${vivarium.id}/members`)
      .withCsrfToken()
      .loginAs(owner)
      .redirects(0)
    removed.assertStatus(303)
    const { broadcasts, stop } = recordBroadcasts()

    await postReading(client, owner, vivarium, {
      measuredAt: '2026-01-15T18:00',
      values: { ph: '7.2' },
    })
    await settle()
    stop()

    assert.sameMembers(
      broadcasts.map(({ channel }) => channel),
      [`users/${owner.id}`, `users/${secondMember.id}`]
    )
    assert.notInclude(
      broadcasts.map(({ channel }) => channel),
      `users/${member.id}`
    )
  })

  test('LIV-12 the signal written on the stream holds the vivarium and the topic only', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const stream = openStream()
    try {
      const subscribed = await sendSubscription(client, user, {
        uid: stream.uid,
        channel: `users/${user.id}`,
      })
      subscribed.assertStatus(204)

      await postReading(client, user, vivarium, {
        measuredAt: '2026-01-15T18:00',
        values: { ph: '7.2' },
      })
      await settle()

      assert.deepEqual(stream.messages(), [
        {
          channel: `users/${user.id}`,
          payload: { vivariumId: vivarium.id, topic: 'measures' },
        },
      ])
    } finally {
      stream.close()
    }
  })
})

test.group('Live updates: subscriptions', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('LIV-13 with an open stream, a user subscribes to their own channel only', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const secondMember = await UserFactory.create()
    const { vivarium } = await vivariumTracking(['ph'], user)
    const stream = openStream()
    try {
      for (const channel of [
        `users/${secondMember.id}`,
        `vivariums/${vivarium.id}`,
        `users/${user.id}/other`,
        'anything',
      ]) {
        const refused = await sendSubscription(client, user, { uid: stream.uid, channel })
        refused.assertStatus(400)
        assert.deepEqual(transmit.getSubscribersFor(channel), [], channel)
      }

      const own = await sendSubscription(client, user, {
        uid: stream.uid,
        channel: `users/${user.id}`,
      })
      own.assertStatus(204)
      assert.deepEqual(transmit.getSubscribersFor(`users/${user.id}`), [stream.uid])
    } finally {
      stream.close()
    }
  })

  test('LIV-14 without session, the stream and the subscription answer 401 and keep no URL to return to', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const stream = openStream()
    try {
      const events = await client
        .get('/__transmit/events')
        .qs({ uid: 'a-tab' })
        .header('accept', 'text/event-stream')
        .redirects(0)
      events.assertStatus(401)
      const subscription = await sendSubscription(client, null, {
        uid: stream.uid,
        channel: `users/${user.id}`,
      })
      subscription.assertStatus(401)
      const withoutToken = await sendSubscription(
        client,
        null,
        { uid: stream.uid, channel: `users/${user.id}` },
        { csrf: false }
      )
      withoutToken.assertStatus(401)
      assert.deepEqual(transmit.getSubscribersFor(`users/${user.id}`), [])

      for (const response of [events, subscription, withoutToken]) {
        const login = await client
          .post('/login')
          .withSession(response.session())
          .withInertia()
          .form({ email: user.email, password: 'secret-password' })
          .withCsrfToken()
          .redirects(0)
        login.assertHeader('location', '/')
      }
    } finally {
      stream.close()
    }
  })

  test('LIV-15 a subscription or an unsubscription without CSRF token is not applied', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const channel = `users/${user.id}`
    const stream = openStream()
    try {
      const forged = await sendSubscription(
        client,
        user,
        { uid: stream.uid, channel },
        { csrf: false }
      )
      forged.assertStatus(403)
      assert.deepEqual(transmit.getSubscribersFor(channel), [])

      expectStatus(await sendSubscription(client, user, { uid: stream.uid, channel }), 204)
      const forgedOff = await sendSubscription(
        client,
        user,
        { uid: stream.uid, channel },
        { action: 'unsubscribe', csrf: false }
      )
      forgedOff.assertStatus(403)
      assert.deepEqual(transmit.getSubscribersFor(channel), [stream.uid])

      const off = await sendSubscription(
        client,
        user,
        { uid: stream.uid, channel },
        { action: 'unsubscribe' }
      )
      off.assertStatus(204)
      assert.deepEqual(transmit.getSubscribersFor(channel), [])
    } finally {
      stream.close()
    }
  })
})
