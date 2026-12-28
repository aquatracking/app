import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import User from '#models/user'
import Vivarium from '#models/vivarium'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'
import VivariumMember from '#models/vivarium_member'
import TrackedMeasure from '#models/tracked_measure'
import type { ApiClient } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { storeCover, writeFiles } from '#tests/helpers/photos'
import { waitForLockWaiters } from '#tests/helpers/locks'
import { callTool, connectApp, expectStatus } from '#tests/helpers/assistants'
import { sendDuringArchiving } from '#tests/helpers/vivariums'
import { fieldErrors, renderedPage, textOf } from '#tests/helpers/responses'
import {
  deleteReading,
  measuresOf,
  postReading,
  putReading,
  storeMeasures,
  vivariumTracking,
} from '#tests/helpers/measures'

/**
 * Sharing of a vivarium (docs/features/11-sharing.md).
 */

const OWNER_ONLY = { type: 'error', message: 'Reserved to the owner of the tank.' }
const ARCHIVED = { type: 'error', message: 'This tank is archived: unarchive it to change it.' }

/**
 * An aquarium of Marie Curie tracking pH, shared with Pierre Curie.
 */
async function sharedVivarium(memberEmail = 'pierre@example.com') {
  const owner = await UserFactory.merge({ firstName: 'Marie', lastName: 'Curie' }).create()
  const { vivarium } = await vivariumTracking(['ph'], owner)
  vivarium.name = 'Salon'
  await vivarium.save()
  const member = await UserFactory.merge({
    firstName: 'Pierre',
    lastName: 'Curie',
    email: memberEmail,
  }).create()
  const membership = await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
  return { owner, member, vivarium, membership }
}

function addMember(client: ApiClient, actor: User, vivarium: Vivarium, email: string) {
  return client
    .post(`/vivariums/${vivarium.id}/members`)
    .withInertia()
    .header('referer', `/vivariums/${vivarium.id}/members`)
    .json({ email })
    .withCsrfToken()
    .loginAs(actor)
    .redirects(0)
}

function removeMember(client: ApiClient, actor: User, vivarium: Vivarium, memberId: string) {
  return client
    .delete(`/vivariums/${vivarium.id}/members/${memberId}`)
    .withInertia()
    .header('referer', `/vivariums/${vivarium.id}/members`)
    .withCsrfToken()
    .loginAs(actor)
    .redirects(0)
}

function leave(client: ApiClient, actor: User, vivarium: Vivarium) {
  return client
    .delete(`/vivariums/${vivarium.id}/membership`)
    .withInertia()
    .header('referer', `/vivariums/${vivarium.id}/members`)
    .withCsrfToken()
    .loginAs(actor)
    .redirects(0)
}

async function memberIdsOf(vivarium: Vivarium) {
  const members = await VivariumMember.query().where('vivarium_id', vivarium.id)
  return members.map((member) => member.userId).sort()
}

type Card = { name: string; isOwner: boolean; ownerName: string | null; membersCount: number }

async function homeCards(client: ApiClient, user: User, path = '/') {
  const response = await client.get(path).withInertia().loginAs(user)
  return (response.inertiaProps as { vivariums: Card[] }).vivariums.map(
    ({ name, isOwner, ownerName, membersCount }) => ({ name, isOwner, ownerName, membersCount })
  )
}

test.group('Sharing', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })

  test('SHR-1 the owner shares a vivarium by the email of an account, which sees and reads it', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ firstName: 'Marie', lastName: 'Curie' }).create()
    const { vivarium } = await vivariumTracking(['ph'], owner)
    const member = await UserFactory.merge({ email: 'pierre@example.com' }).create()
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    const photo = await writeFiles(await storeCover(vivarium))

    const response = await addMember(client, owner, vivarium, ' Pierre@Example.COM ')

    response.assertHeader('location', `/vivariums/${vivarium.id}/members`)
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'The tank is now shared with pierre@example.com.',
    })
    assert.deepEqual(await memberIdsOf(vivarium), [member.id])

    assert.deepEqual(await homeCards(client, member), [
      { name: vivarium.name, isOwner: false, ownerName: 'Marie Curie', membersCount: 1 },
    ])
    for (const path of [
      `/vivariums/${vivarium.id}`,
      `/vivariums/${vivarium.id}/activity`,
      `/vivariums/${vivarium.id}/charts/ph`,
      `/vivariums/${vivarium.id}/members`,
      `/vivariums/${vivarium.id}/photos`,
      `/vivariums/${vivarium.id}/photos/${photo.id}/image`,
      `/vivariums/${vivarium.id}/photos/${photo.id}/thumbnail`,
    ]) {
      const page = await client.get(path).loginAs(member)
      assert.equal(page.status(), 200, path)
    }
    const dashboard = await client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(member)
    dashboard.assertInertiaPropsContains({
      vivarium: { isOwner: false, ownerName: 'Marie Curie' },
    })
  })

  test('SHR-2 an email without account, of the owner or of a member is refused on the field', async ({
    client,
    assert,
  }) => {
    const { owner, member, vivarium } = await sharedVivarium()
    const french = await UserFactory.merge({ locale: 'fr' }).create()
    const frenchVivarium = await VivariumFactory.merge({ userId: french.id }).create()

    for (const [email, message] of [
      ['nobody@example.com', 'No account with this email'],
      [owner.email, 'This is the email of the owner of the tank'],
      [member.email.toUpperCase(), 'This person is already a member of this tank'],
    ]) {
      const response = await addMember(client, owner, vivarium, email)
      response.assertHeader('location', `/vivariums/${vivarium.id}/members`)
      assert.deepEqual(fieldErrors(response, 'email'), [message], email)
    }
    assert.deepEqual(await memberIdsOf(vivarium), [member.id])

    const refused = await addMember(client, french, frenchVivarium, 'nobody@example.com')
    assert.deepEqual(fieldErrors(refused, 'email'), ['Aucun compte avec cet email'])
    assert.deepEqual(await memberIdsOf(frenchVivarium), [])
  })

  test('SHR-4 a user who is neither owner nor member gets 404 everywhere, administrators included', async ({
    client,
    assert,
  }) => {
    const { owner, membership, vivarium } = await sharedVivarium()
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    const intruder = await UserFactory.merge({ isAdmin: true }).create()
    const send = (request: ReturnType<ApiClient['get']>) =>
      request.withInertia().withCsrfToken().loginAs(intruder).redirects(0)
    const base = `/vivariums/${vivarium.id}`

    const requests = {
      show: () => send(client.get(base)),
      activity: () => send(client.get(`${base}/activity`)),
      chart: () => send(client.get(`${base}/charts/ph`)),
      edit: () => send(client.get(`${base}/edit`)),
      trackedMeasures: () => send(client.get(`${base}/tracked-measures`)),
      reading: () =>
        send(
          client
            .post(`${base}/readings`)
            .json({ measuredAt: '2026-01-15T18:00', values: { ph: '7.5' } })
        ),
      members: () => send(client.get(`${base}/members`)),
      addMember: () => send(client.post(`${base}/members`).json({ email: intruder.email })),
      removeMember: () => send(client.delete(`${base}/members/${membership.id}`)),
      leave: () => send(client.delete(`${base}/membership`)),
      archive: () => send(client.post(`${base}/archive`)),
    }
    for (const [name, request] of Object.entries(requests)) {
      const response = await request()
      assert.equal(response.status(), 404, name)
    }

    assert.deepEqual(await homeCards(client, intruder), [])
    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T17:00:00Z ph=7'])
    assert.lengthOf(await memberIdsOf(vivarium), 1)
    await vivarium.refresh()
    assert.isFalse(vivarium.isArchived)
    assert.equal(vivarium.userId, owner.id)
  })

  test('SHR-5 a member creates, corrects and deletes a reading', async ({ client, assert }) => {
    const { member, vivarium } = await sharedVivarium()

    const created = await postReading(client, member, vivarium, {
      measuredAt: '2026-01-15T17:00',
      values: { ph: '7.2' },
    })
    created.assertStatus(302)
    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T17:00:00Z ph=7.2'])

    await putReading(client, member, vivarium, '2026-01-15T17:00:00Z', {
      measuredAt: '2026-01-15T17:00',
      values: { ph: '7.4' },
    })
    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T17:00:00Z ph=7.4'])

    await deleteReading(client, member, vivarium, '2026-01-15T17:00:00Z')
    assert.deepEqual(await measuresOf(vivarium), [])
  })

  test('SHR-6 a member is refused every action of the owner, and nothing changes', async ({
    client,
    assert,
  }) => {
    const { owner, member, vivarium } = await sharedVivarium()
    const other = await UserFactory.create()
    const otherMembership = await VivariumMember.create({
      vivariumId: vivarium.id,
      userId: other.id,
    })
    const tracked = await TrackedMeasure.findByOrFail('vivarium_id', vivarium.id)
    const cover = await storeCover(vivarium)
    const base = `/vivariums/${vivarium.id}`
    const send = (request: ReturnType<ApiClient['get']>) =>
      request.withInertia().header('referer', base).withCsrfToken().loginAs(member).redirects(0)

    const requests = {
      edit: () => send(client.get(`${base}/edit`)),
      update: () => send(client.put(base).json({ name: 'Renamed', waterType: 'fresh' })),
      chooseCover: () => send(client.put(`${base}/cover`).json({ photoId: cover.id })),
      removeCover: () => send(client.delete(`${base}/cover`)),
      frame: () => send(client.put(`${base}/photos/${cover.id}/framing`)),
      trackedMeasures: () => send(client.get(`${base}/tracked-measures`)),
      track: () => send(client.post(`${base}/tracked-measures`).json({ code: 'kh' })),
      reorder: () => send(client.put(`${base}/tracked-measures/order`).json({ ids: [tracked.id] })),
      untrack: () => send(client.delete(`${base}/tracked-measures/${tracked.id}`)),
      targetRange: () =>
        send(
          client.put(`${base}/tracked-measures/${tracked.id}`).form({
            alertMin: '6',
            targetMin: '',
            targetMax: '',
            alertMax: '',
            measureEveryDays: '3',
            staleAfterDays: '6',
          })
        ),
      archive: () => send(client.post(`${base}/archive`)),
      unarchive: () => send(client.post(`${base}/unarchive`)),
      addMember: () => send(client.post(`${base}/members`).json({ email: 'nobody@example.com' })),
      removeMember: () => send(client.delete(`${base}/members/${otherMembership.id}`)),
    }
    for (const [name, request] of Object.entries(requests)) {
      const response = await request()
      assert.equal(response.header('location'), base, name)
      response.assertFlashMessage('notification', OWNER_ONLY)
    }

    await vivarium.refresh()
    assert.equal(vivarium.name, 'Salon')
    assert.isFalse(vivarium.isArchived)
    assert.lengthOf(await TrackedMeasure.query().where('vivarium_id', vivarium.id), 1)
    const schedule = tracked.schedule
    await tracked.refresh()
    assert.isNull(tracked.alertMin)
    assert.deepEqual(tracked.schedule, schedule)
    assert.deepEqual(await memberIdsOf(vivarium), [member.id, other.id].sort())
    await cover.refresh()
    assert.isTrue(cover.isCover)

    /**
     * The dashboard shows none of these actions to a member.
     */
    const dashboard = await client.get(base).withInertia().loginAs(member)
    const text = textOf(renderedPage(await client.get(base).loginAs(member)))
    dashboard.assertInertiaPropsContains({ vivarium: { isOwner: false } })
    for (const label of ['Edit', 'Archive', 'Tracked parameters']) {
      assert.notInclude(text, label)
    }

    /**
     * Nor does the chart page show the menu whose only entry is the link
     * to the target ranges, which its owner sees.
     */
    const chart = `${base}/charts/ph`
    const menu = 'aria-label="More actions"'
    assert.include(renderedPage(await client.get(chart).loginAs(owner)), menu)
    const ofMember = renderedPage(await client.get(chart).loginAs(member))
    assert.notInclude(ofMember, menu)
    assert.notInclude(ofMember, `${base}/tracked-measures`)
  })

  test('SHR-7 the members page lists the owner and the members, with emails for the owner only', async ({
    client,
    assert,
  }) => {
    const { owner, member, vivarium } = await sharedVivarium()
    const other = await UserFactory.merge({
      firstName: 'Irène',
      lastName: 'Joliot',
      email: 'irene@example.com',
    }).create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: other.id })
    const path = `/vivariums/${vivarium.id}/members`

    const forOwner = await client.get(path).withInertia().loginAs(owner)
    const ownerProps = forOwner.inertiaProps as {
      ownerName: string
      members: { displayName: string; email?: string; memberSince: string }[]
    }
    assert.equal(ownerProps.ownerName, 'Marie Curie')
    assert.deepEqual(
      ownerProps.members.map(({ displayName, email }) => [displayName, email]),
      [
        ['Pierre Curie', 'pierre@example.com'],
        ['Irène Joliot', 'irene@example.com'],
      ]
    )
    assert.match(ownerProps.members[0].memberSince, /^\d{4}-\d{2}-\d{2}T.*Z$/)

    const ownerPage = textOf(renderedPage(await client.get(path).loginAs(owner)))
    assert.include(ownerPage, 'Marie Curie Owner')
    assert.include(ownerPage, 'pierre@example.com')

    /**
     * A member sees the names, never the email of another: not in the
     * props, not in the page rendered by the server (their own email is
     * in the props of every page, as the signed-in user).
     */
    const forMember = await client.get(path).loginAs(member)
    const memberPage = textOf(renderedPage(forMember))
    assert.include(memberPage, 'Irène Joliot')
    assert.include(memberPage, 'Pierre Curie')
    assert.notInclude(forMember.text(), 'irene@example.com')
    assert.notInclude(forMember.text(), owner.email)
    const memberResponse = await client.get(path).withInertia().loginAs(member)
    const memberProps = memberResponse.inertiaProps as { members: Record<string, unknown>[] }
    assert.isTrue(memberProps.members.every((row) => !('email' in row)))
  })

  test('SHR-8 the owner removes a member, who loses access while their readings stay', async ({
    client,
    assert,
  }) => {
    const { owner, member, membership, vivarium } = await sharedVivarium()
    await postReading(client, member, vivarium, {
      measuredAt: '2026-01-15T17:00',
      values: { ph: '7.2' },
    })

    const response = await removeMember(client, owner, vivarium, membership.id)

    response.assertHeader('location', `/vivariums/${vivarium.id}/members`)
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'Pierre Curie no longer has access to the tank.',
    })
    assert.deepEqual(await memberIdsOf(vivarium), [])
    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T17:00:00Z ph=7.2'])
    const page = await client.get(`/vivariums/${vivarium.id}`).loginAs(member)
    page.assertStatus(404)
    const reading = await postReading(client, member, vivarium, {
      measuredAt: '2026-01-15T18:00',
      values: { ph: '7.4' },
    })
    reading.assertStatus(404)

    /**
     * A member of another vivarium, or an unknown id, is not found.
     */
    const elsewhere = await sharedVivarium('jacques@example.com')
    for (const id of [elsewhere.membership.id, '01900000-0000-7000-8000-000000000000']) {
      const refused = await removeMember(client, owner, vivarium, id)
      refused.assertStatus(404)
    }
    assert.lengthOf(await memberIdsOf(elsewhere.vivarium), 1)
  })

  test('SHR-9 a member leaves the vivarium; its owner cannot', async ({ client, assert }) => {
    const { owner, member, vivarium } = await sharedVivarium()

    const response = await leave(client, member, vivarium)

    response.assertHeader('location', '/')
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'You left Salon.',
    })
    assert.deepEqual(await homeCards(client, member), [])
    expectStatus(await client.get(`/vivariums/${vivarium.id}`).loginAs(member), 404)
    expectStatus(await leave(client, member, vivarium), 404)

    const refused = await leave(client, owner, vivarium)
    refused.assertHeader('location', `/vivariums/${vivarium.id}/members`)
    refused.assertFlashMessage('notification', {
      type: 'error',
      message: 'You own this tank: you cannot leave it. Archive it if it is no longer in service.',
    })
    const kept = await Vivarium.findOrFail(vivarium.id)
    assert.equal(kept.userId, owner.id)
  })

  test('SHR-10 an archived vivarium stays readable by its members; members can be removed, not added', async ({
    client,
    assert,
  }) => {
    const { owner, member, membership, vivarium } = await sharedVivarium()
    const other = await UserFactory.create()
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()

    assert.deepEqual(await homeCards(client, member), [])
    assert.deepEqual(await homeCards(client, member, '/vivariums/archived'), [
      { name: 'Salon', isOwner: false, ownerName: 'Marie Curie', membersCount: 1 },
    ])
    expectStatus(await client.get(`/vivariums/${vivarium.id}`).loginAs(member), 200)
    expectStatus(await client.get(`/vivariums/${vivarium.id}/activity`).loginAs(member), 200)

    const reading = await postReading(client, member, vivarium, {
      measuredAt: '2026-01-15T17:00',
      values: { ph: '7.2' },
    })
    reading.assertFlashMessage('notification', ARCHIVED)
    assert.deepEqual(await measuresOf(vivarium), [])

    const unarchive = await client
      .post(`/vivariums/${vivarium.id}/unarchive`)
      .withInertia()
      .header('referer', `/vivariums/${vivarium.id}`)
      .withCsrfToken()
      .loginAs(member)
      .redirects(0)
    unarchive.assertFlashMessage('notification', OWNER_ONLY)

    const added = await addMember(client, owner, vivarium, other.email)
    added.assertFlashMessage('notification', ARCHIVED)
    assert.deepEqual(await memberIdsOf(vivarium), [member.id])

    const third = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: third.id })
    const removed = await removeMember(client, owner, vivarium, membership.id)
    removed.assertHeader('location', `/vivariums/${vivarium.id}/members`)
    const left = await leave(client, third, vivarium)
    left.assertHeader('location', '/')
    assert.deepEqual(await memberIdsOf(vivarium), [])
    await vivarium.refresh()
    assert.isTrue(vivarium.isArchived)
  })

  test('SHR-12 the cards tell who shares a vivarium and with how many people', async ({
    client,
    assert,
  }) => {
    const { owner, member, vivarium } = await sharedVivarium()
    const other = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: other.id })
    await VivariumFactory.merge({ userId: owner.id, name: 'Bureau' }).create()
    await VivariumFactory.merge({ userId: member.id, name: 'Chambre' }).create()

    assert.deepEqual(await homeCards(client, owner), [
      { name: 'Bureau', isOwner: true, ownerName: null, membersCount: 0 },
      { name: 'Salon', isOwner: true, ownerName: null, membersCount: 2 },
    ])
    assert.deepEqual(await homeCards(client, member), [
      { name: 'Chambre', isOwner: true, ownerName: null, membersCount: 0 },
      { name: 'Salon', isOwner: false, ownerName: 'Marie Curie', membersCount: 2 },
    ])

    const ownerHome = textOf(renderedPage(await client.get('/').loginAs(owner)))
    assert.include(ownerHome, 'Shared with 2 people')
    assert.notInclude(ownerHome, 'Shared with 0')
    const memberHome = textOf(renderedPage(await client.get('/').loginAs(member)))
    assert.include(memberHome, 'Shared by Marie Curie')

    /**
     * One query for the cards, whatever the number of vivariums: the
     * owners are preloaded, the members counted in the query.
     */
    const viewer = await UserFactory.create()
    const shareWithViewer = async (count: number) => {
      for (let index = 0; index < count; index++) {
        const shared = await VivariumFactory.merge({ userId: owner.id }).create()
        await VivariumMember.create({ vivariumId: shared.id, userId: viewer.id })
      }
    }
    const countQueries = async () => {
      let queries = 0
      const count = () => queries++
      db.connection().getWriteClient().on('query', count)
      await client.get('/').withInertia().loginAs(viewer)
      db.connection().getWriteClient().off('query', count)
      return queries
    }
    await shareWithViewer(1)
    /**
     * The first request also records the last activity of the user.
     */
    await countQueries()
    const withOne = await countQueries()
    await shareWithViewer(4)
    assert.equal(await countQueries(), withOne)
  })

  test('SHR-13 deleting a member keeps the vivarium; deleting the owner deletes it for its members', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.merge({ isAdmin: true }).create()
    const { owner, member, vivarium } = await sharedVivarium()
    await VivariumFactory.merge({ userId: owner.id }).create()
    const other = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: other.id })

    const list = await client.get('/admin/users').withInertia().loginAs(admin)
    const rows = (
      list.inertiaProps as {
        users: { id: string; vivariumsCount: number; sharedVivariumsCount: number }[]
      }
    ).users
    const row = (user: User) => rows.find(({ id }) => id === user.id)
    assert.deepInclude(row(owner), { vivariumsCount: 2, sharedVivariumsCount: 1 })
    assert.deepInclude(row(member), { vivariumsCount: 0, sharedVivariumsCount: 0 })

    const deleteAccount = (target: User) =>
      client
        .delete(`/admin/users/${target.id}`)
        .withInertia()
        .header('referer', '/admin/users')
        .form({ email: target.email })
        .withCsrfToken()
        .loginAs(admin)
        .redirects(0)

    await deleteAccount(member)
    assert.isNotNull(await Vivarium.find(vivarium.id))
    assert.deepEqual(await memberIdsOf(vivarium), [other.id])

    await deleteAccount(owner)
    assert.isNull(await Vivarium.find(vivarium.id))
    assert.lengthOf(await VivariumMember.query().where('user_id', other.id), 0)
    assert.isNotNull(await User.find(other.id))
  })

  test('SHR-14 the assistant of a member reads and records on the shared vivarium until removed', async ({
    client,
    assert,
  }) => {
    const { owner, member, membership, vivarium } = await sharedVivarium()
    await VivariumFactory.merge({ userId: member.id, name: 'Chambre' }).create()
    await VivariumFactory.merge({ userId: owner.id, name: 'Bureau' }).create()
    await storeMeasures(vivarium, '2026-01-14T17:00:00Z', { ph: 7 })
    const { token } = await connectApp(member)

    const { data: list } = await callTool(client, token, 'list_vivariums')
    assert.deepEqual(
      list.vivariums.map(({ name, owned, ownerName }: Record<string, unknown>) => [
        name,
        owned,
        ownerName,
      ]),
      [
        ['Chambre', true, null],
        ['Salon', false, 'Marie Curie'],
      ]
    )

    const { data: details } = await callTool(client, token, 'get_vivarium', {
      vivariumId: vivarium.id,
    })
    assert.deepInclude(details.vivarium, { owned: false, ownerName: 'Marie Curie' })
    const readings = await callTool(client, token, 'list_readings', { vivariumId: vivarium.id })
    assert.equal(readings.data.totalReadings, 1)
    const series = await callTool(client, token, 'get_series', {
      vivariumId: vivarium.id,
      type: 'ph',
      range: 'all',
    })
    assert.isFalse(series.isError)

    const created = await callTool(client, token, 'create_reading', {
      vivariumId: vivarium.id,
      measuredAt: '2026-01-15T17:00',
      values: { ph: 7.2 },
    })
    assert.isFalse(created.isError, created.text)
    const updated = await callTool(client, token, 'update_reading', {
      vivariumId: vivarium.id,
      measuredAt: '2026-01-15T17:00:00Z',
      values: { ph: 7.4 },
    })
    assert.isFalse(updated.isError, updated.text)
    const targetRange = await callTool(client, token, 'set_target_range', {
      vivariumId: vivarium.id,
      type: 'ph',
      alertMin: 6,
    })
    assert.isTrue(targetRange.isError)
    assert.equal(targetRange.text, 'Reserved to the owner of the tank.')
    const untouched = await TrackedMeasure.findByOrFail('vivarium_id', vivarium.id)
    assert.isNull(untouched.alertMin)
    assert.deepEqual(await measuresOf(vivarium), [
      '2026-01-14T17:00:00Z ph=7',
      '2026-01-15T17:00:00Z ph=7.4',
    ])

    await membership.delete()
    for (const [name, args] of [
      ['get_vivarium', {}],
      ['list_readings', {}],
      ['create_reading', { measuredAt: '2026-01-16T17:00', values: { ph: 7 } }],
    ] as const) {
      const refused = await callTool(client, token, name, { vivariumId: vivarium.id, ...args })
      assert.equal(refused.text, 'Tank not found.', name)
    }
    const { data: after } = await callTool(client, token, 'list_vivariums')
    assert.deepEqual(
      after.vivariums.map(({ name }: { name: string }) => name),
      ['Chambre']
    )
  })

  test('SHR-15 a reading of a member shows at the local time of the owner', async ({
    client,
    assert,
  }) => {
    const { owner, member, vivarium } = await sharedVivarium()
    owner.timezone = 'Europe/Paris'
    await owner.save()
    member.timezone = 'America/Toronto'
    await member.save()

    await postReading(client, member, vivarium, {
      measuredAt: '2026-01-15T18:00',
      values: { ph: '7.2' },
    })

    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T23:00:00Z ph=7.2'])
    const edit = await client
      .get(`/vivariums/${vivarium.id}/readings/2026-01-15T23:00:00Z/edit`)
      .withInertia()
      .loginAs(owner)
    edit.assertInertiaPropsContains({
      editedReading: { measuredAt: '2026-01-15T23:00:00Z', localMeasuredAt: '2026-01-16T00:00' },
    })
  })
})

test.group('Sharing on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.teardown(() => testUtils.db().seed())

  test('SHR-3 two simultaneous additions of the same email create one member', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: owner.id }).create()
    const invited = await UserFactory.create()

    /**
     * Both requests pass the validator, then wait for the lock on the
     * vivarium: they insert one after the other.
     */
    const lock = await db.transaction()
    let responses
    try {
      await lock.rawQuery('select id from vivariums where id = ? for update', [vivarium.id])
      const first = Promise.resolve(addMember(client, owner, vivarium, invited.email))
      const second = Promise.resolve(addMember(client, owner, vivarium, invited.email))
      await waitForLockWaiters(2)
      await lock.commit()
      responses = await Promise.all([first, second])
    } finally {
      if (!lock.isCompleted) {
        await lock.rollback()
      }
    }

    const notifications = responses
      .map((response) => (response.flashMessages().notification as { message: string }).message)
      .sort()
    assert.deepEqual(notifications, [
      'The tank is now shared with ' + invited.email + '.',
      'This person is already a member of this tank.',
    ])
    assert.deepEqual(await memberIdsOf(vivarium), [invited.id])
  })

  test('SHR-11 a member added while the vivarium is archived is refused', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: owner.id }).create()
    const invited = await UserFactory.create()

    const response = await sendDuringArchiving(vivarium, () =>
      addMember(client, owner, vivarium, invited.email)
    )

    response.assertHeader('location', `/vivariums/${vivarium.id}/members`)
    response.assertFlashMessage('notification', ARCHIVED)
    assert.deepEqual(await memberIdsOf(vivarium), [])
  })
})
