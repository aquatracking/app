import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { ApiClient } from '@japa/api-client'
import VivariumMember from '#models/vivarium_member'
import { AgendaService } from '#services/agenda_service'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { reloadedProp, vivariumWithLog } from '#tests/helpers/log'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { countCalls, countQueries, setSchedule } from '#tests/helpers/schedule'
import { dueOf, storePlanned, storeTask, todoProps } from '#tests/helpers/routine'

/**
 * Wednesday 9 December 2026, at noon in UTC.
 */
const NOW = '2026-12-09T12:00:00Z'

/**
 * A vivarium with four elements due (a task overdue, a planned entry of
 * today, a parameter stale and one to measure), and what does not count:
 * the projections of the task, a task of tomorrow, a planned entry
 * without date and a parameter due later today.
 */
async function vivariumWithDue(user?: User) {
  const tracked = await vivariumTracking(['ph', 'kh', 'no3'], user)
  const { vivarium } = tracked
  await storeTask(
    vivarium,
    { category: 'maintenance', task: 'Filter' },
    { frequency: 'week', weekdays: [1], startsOn: '2026-12-07' }
  )
  await storeTask(
    vivarium,
    { category: 'pruning' },
    { frequency: 'day', interval: 5, startsOn: '2026-12-10' }
  )
  await storePlanned(vivarium, { category: 'pruning' }, '2026-12-09')
  await storePlanned(vivarium, { category: 'pruning' })
  await setSchedule(vivarium, 'ph', { staleAfterDays: 10 })
  await storeMeasures(vivarium, '2026-11-20T18:00:00Z', { ph: 7 })
  await setSchedule(vivarium, 'kh', { measureEveryDays: 7 })
  await storeMeasures(vivarium, '2026-12-01T18:00:00Z', { kh: 6 })
  await setSchedule(vivarium, 'no3', { measureEveryDays: 7 })
  await storeMeasures(vivarium, '2026-12-02T18:00:00Z', { no3: 10 })
  return tracked
}

async function dueCountOf(client: ApiClient, user: User, url: string) {
  const response = await client.get(url).withInertia().loginAs(user)
  return (response.inertiaProps as { dueCount?: number | null }).dueCount
}

test.group('Navigation: number due', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    freezeNow(NOW)
    return () => unfreezeNow()
  })

  test('UIX-9 the pages of a vivarium get the number of tasks and planned entries overdue or of today, and of parameters stale or to measure, without projection nor what is due later', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithDue()
    const { vivarium: other } = await vivariumWithLog({}, user)
    await storePlanned(other, { category: 'pruning' }, '2026-12-09')

    for (const page of ['', '/charts/ph', '/todo', '/activity', '/population', '/edit']) {
      assert.equal(await dueCountOf(client, user, `/vivariums/${vivarium.id}${page}`), 4, page)
    }
    assert.equal(await dueCountOf(client, user, `/vivariums/${other.id}`), 1)

    /**
     * The "To do" page shows one more: the parameter due later today.
     */
    assert.lengthOf(dueOf(await todoProps(client, user, vivarium)), 5)
  })

  test('UIX-9 an archived vivarium has no number, one without anything due has 0', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithDue()
    const { vivarium: idle } = await vivariumWithLog({}, user)
    await vivarium.merge({ archivedAt: DateTime.now() }).save()

    for (const page of ['', '/todo', '/activity', '/devices']) {
      assert.isNull(await dueCountOf(client, user, `/vivariums/${vivarium.id}${page}`), page)
    }
    assert.strictEqual(await dueCountOf(client, user, `/vivariums/${idle.id}`), 0)
  })

  test('UIX-9 today is the one of the time zone of the user', async ({ client, assert }) => {
    const { user, vivarium } = await vivariumWithLog()
    const ahead = await UserFactory.merge({ timezone: 'Pacific/Auckland' }).create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: ahead.id })
    await storePlanned(vivarium, { category: 'pruning' }, '2026-12-10')

    for (const url of [`/vivariums/${vivarium.id}`, '/agenda']) {
      assert.strictEqual(await dueCountOf(client, user, url), 0, url)
      assert.strictEqual(await dueCountOf(client, ahead, url), 1, url)
    }
  })

  test('UIX-10 outside a vivarium, the pages get the sum of the vivariums in service the user owns or is a member of, and nothing of the others', async ({
    client,
    assert,
  }) => {
    const { user } = await vivariumWithDue()
    const friend = await UserFactory.create()
    const { vivarium: shared } = await vivariumWithDue(friend)
    await VivariumMember.create({ vivariumId: shared.id, userId: user.id })
    const { vivarium: unseen } = await vivariumWithDue(friend)
    const { vivarium: archived } = await vivariumWithDue(user)
    await archived.merge({ archivedAt: DateTime.now() }).save()

    for (const url of ['/', '/agenda', '/profile', '/vivariums/archived', '/unknown-page']) {
      assert.equal(await dueCountOf(client, user, url), 8, url)
    }
    assert.equal(await dueCountOf(client, user, `/vivariums/${shared.id}`), 4)
    const hidden = await client.get(`/vivariums/${unseen.id}`).withInertia().loginAs(user)
    hidden.assertStatus(404)
    assert.isNull((hidden.inertiaProps as { dueCount: unknown }).dueCount)
  })

  test('UIX-10 a page without session gets no number', async ({ client, assert }) => {
    await vivariumWithDue()

    for (const url of ['/login', '/unknown-page']) {
      const response = await client.get(url).withInertia()
      assert.isNull((response.inertiaProps as { dueCount: unknown }).dueCount, url)
    }
  })

  test('UIX-10 a page makes the same number of queries with 1 and 10 vivariums', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithDue()
    const urls = ['/profile', '/', '/agenda', `/vivariums/${vivarium.id}`]
    const queries = async () => {
      const counts: Record<string, number> = {}
      for (const url of urls) {
        counts[url] = await countQueries(() => client.get(url).withInertia().loginAs(user))
      }
      return counts
    }

    await queries()
    const withOne = await queries()
    for (let index = 0; index < 9; index++) {
      await vivariumWithDue(user)
    }
    assert.deepEqual(await queries(), withOne)
    assert.equal(await dueCountOf(client, user, '/profile'), 40)
  })

  test('UIX-10 a partial reload computes the number only when it asks for it', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithDue()
    const url = `/vivariums/${vivarium.id}`
    const reload = (prop: string) => reloadedProp(client, user, url, 'vivariums/show', prop)

    assert.equal(await countCalls(AgendaService, 'dueCount', () => reload('tiles')), 0)
    assert.equal(await reload('dueCount'), 4)
  })
})

test.group('Navigation: list of vivariums', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('UIX-11 the list of the vivariums tells which ones the user owns, with their kind, profile and volume', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const friend = await UserFactory.create()
    await VivariumFactory.merge({ userId: user.id, name: 'Own', volumeLiters: 120 }).create()
    const shared = await VivariumFactory.merge({
      userId: friend.id,
      name: 'Shared',
      kind: 'terrarium',
      waterType: null,
      climate: 'tropical',
    }).create()
    await VivariumMember.create({ vivariumId: shared.id, userId: user.id })
    const profiles = async (viewer: User, vivarium?: Vivarium) => {
      const response = await client
        .get(vivarium ? `/vivariums/${vivarium.id}/todo` : '/profile')
        .withInertia()
        .loginAs(viewer)
      const { navigationVivariums } = response.inertiaProps as unknown as {
        navigationVivariums: Record<string, unknown>[]
      }
      return navigationVivariums.map(
        ({ name, isOwner, kind, waterType, climate, volumeLiters }) =>
          `${name} ${isOwner} ${kind} ${waterType} ${climate} ${volumeLiters}`
      )
    }

    const expected = [
      'Own true aquarium fresh null 120',
      'Shared false terrarium null tropical null',
    ]
    assert.deepEqual(await profiles(user), expected)
    assert.deepEqual(await profiles(user, shared), expected)
    assert.deepEqual(await profiles(friend), ['Shared true terrarium null tropical null'])
  })
})
