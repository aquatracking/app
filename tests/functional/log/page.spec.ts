import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import type { ApiResponse } from '@japa/api-client'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { activityProps, outline } from '#tests/helpers/activity'
import { entriesOf, logEntries, storeEntry, vivariumWithLog } from '#tests/helpers/log'

/**
 * Texts of the buttons of a page as rendered by the server (SSR).
 */
function renderedButtons(response: ApiResponse) {
  return [...renderedPage(response).matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map(
    ([, button]) => textOf(button)
  )
}

test.group('Log page', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('LOG-12 an entry is listed under its local day in the time zone of the user', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr', timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    await storeEntry(vivarium, user, 'pruning', '2026-12-03T23:30:00Z')

    const days = async () => {
      const props = await activityProps(client, user, vivarium, { tab: 'log' })
      return props.days.map(({ date }) => date)
    }
    assert.deepEqual(await days(), ['2026-12-04'])

    user.timezone = 'America/Toronto'
    await user.save()
    assert.deepEqual(await days(), ['2026-12-03'])
  })

  test('LOG-12 a page stops at the end of its last local day where summer time starts at midnight', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'America/Santiago' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    /**
     * In Santiago, September 6, 2026 starts at 01:00: midnight does not
     * exist. Half past midnight on the 7th is on the first page, with the
     * 19 days after it, and not again on the second with the 6th.
     */
    const start = DateTime.fromISO('2026-09-08T15:00:00Z', { zone: 'utc' })
    for (let day = 0; day < 19; day++) {
      await storeEntry(vivarium, user, 'pruning', start.plus({ days: day }).toISO()!)
    }
    await storeEntry(vivarium, user, 'pruning', '2026-09-07T03:30:00Z')
    await storeEntry(vivarium, user, 'pruning', '2026-09-06T15:00:00Z')

    const first = await activityProps(client, user, vivarium, { tab: 'log' })
    assert.lengthOf(first.days, 20)
    assert.deepEqual(outline(first.days).at(-1), '2026-09-07: 03:30 pruning')

    const second = await activityProps(client, user, vivarium, first.older!)
    assert.deepEqual(outline(second.days), ['2026-09-06: 15:00 pruning'])
  })

  test('LOG-15 the share of a water change is computed from the current net volume of the tank', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    for (const [hour, volumeLiters] of [
      [18, 90],
      [17, 20.7],
      [16, 0.4],
      [15, 0.6],
    ]) {
      await storeEntry(vivarium, user, 'water_change', `2026-01-15T${hour}:00:00Z`, {
        volumeLiters,
      })
    }

    const entries = await logEntries(client, user, vivarium)
    const percents = entries.map((entry) => entry.waterChangePercent)
    assert.deepEqual(percents, [150, 35, 0, 1])

    vivarium.volumeLiters = 120
    await vivarium.save()
    const [largest] = await logEntries(client, user, vivarium)
    assert.equal(largest.waterChangePercent, 75)
  })

  test('LOG-16 the author of an entry is shown on a shared vivarium, and for the entry of another user on one that is not', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ firstName: 'Ada', lastName: 'Lovelace' }).create()
    const member = await UserFactory.merge({ firstName: 'Grace', lastName: 'Hopper' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    const membership = await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    await storeEntry(vivarium, owner, 'pruning', '2026-01-15T18:00:00Z')
    await storeEntry(vivarium, member, 'pruning', '2026-01-15T17:00:00Z')
    const authors = async () => {
      const entries = await logEntries(client, user, vivarium)
      return entries.map(({ author }) => author)
    }

    assert.deepEqual(await authors(), [{ name: 'Ada Lovelace' }, { name: 'Grace Hopper' }])

    /**
     * No member any more: the entry of the former member keeps its name.
     */
    await membership.delete()
    assert.deepEqual(await authors(), [null, { name: 'Grace Hopper' }])
  })

  test('LOG-16 once the account of its author is deleted, the entry stays and shows "deleted account"', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ isAdmin: true }).create()
    const member = await UserFactory.create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    await storeEntry(vivarium, member, 'pruning', '2026-01-15T18:00:00Z')

    await client
      .delete(`/admin/users/${member.id}`)
      .withInertia()
      .header('referer', '/admin/users')
      .form({ email: member.email })
      .withCsrfToken()
      .loginAs(owner)
      .redirects(0)

    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z pruning'])
    const [{ author }] = await logEntries(client, user, vivarium)
    assert.deepEqual(author, { name: null })
  })

  test('LOG-30 the dashboard and a chart have "Add" as their main action, none on an archived vivarium', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const tracked = await app.container.make(TrackedMeasureService)
    await tracked.add(vivarium, 'ph')
    const actions = async (page: string) => {
      const response = await client.get(`/vivariums/${vivarium.id}${page}`).loginAs(user)
      response.assertStatus(200)
      return renderedButtons(response).filter((button) =>
        ['Add', 'New entry', 'New reading'].includes(button)
      )
    }

    assert.deepEqual(await actions(''), ['Add'])
    assert.deepEqual(await actions('/charts/ph'), ['Add'])

    vivarium.archivedAt = DateTime.now()
    await vivarium.save()
    assert.deepEqual(await actions(''), [])
    assert.deepEqual(await actions('/charts/ph'), [])
  })
})
