import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type User from '#models/user'
import app from '@adonisjs/core/services/app'
import VivariumMember from '#models/vivarium_member'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { MEASURE_TYPES } from '#catalog/measure_types'
import { UserFactory } from '#database/factories/user_factory'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import {
  before,
  countQueries,
  dueStatusesOf,
  homeProps,
  renderedTiles,
  renderedTodo,
  setSchedule,
  todoOf,
  trackedMeasureOf,
} from '#tests/helpers/schedule'

/**
 * Where the level of a tracked measure is shown: the tiles of the
 * dashboard, the chart of a type, the "To do" list and the cards of the
 * home page (docs/features/14-measure-schedule.md).
 */

const NOW = '2026-06-15T12:00:00Z'

/**
 * A vivarium of the user with this name, tracking the types of the
 * measures given, each stored at its age in days; null for a type never
 * measured. Freshwater: NO₃ has 7 and 14 days, pH and KH 14 and 30,
 * GH 30 and 60.
 */
async function vivariumWith(user: User, name: string, ages: Record<string, number | null>) {
  const { vivarium } = await vivariumTracking(Object.keys(ages), user)
  await vivarium.merge({ name }).save()
  for (const [code, days] of Object.entries(ages)) {
    if (days !== null) {
      await storeMeasures(vivarium, before(NOW, { days }), { [code]: 7 })
    }
  }
  return vivarium
}

test.group('Measure schedule: display', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('SCH-18 each tile of the dashboard has the level of its tracked measure, with a constant number of queries', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await vivariumWith(user, 'Tank', { no3: 20, ph: 20, gh: 20, kh: null })
    await setSchedule(vivarium, 'gh', {})

    assert.deepEqual(await dueStatusesOf(client, user, vivarium), {
      no3: 'stale',
      ph: 'due',
      gh: null,
      kh: 'due',
    })

    /**
     * As rendered by the server (SSR): a mark with a label, beside the
     * status, and above "No measure".
     */
    const rendered = await client.get(`/vivariums/${vivarium.id}`).loginAs(user)
    const tiles = renderedTiles(rendered)
    assert.match(tiles.no3, /^Nitrate \(NO₃\) On target Stale 7 mg\/L/)
    assert.match(tiles.ph, /^pH Due 7 /)
    assert.match(tiles.gh, /^General hardness \(GH\) 7 °dGH/)
    assert.equal(tiles.kh, 'Carbonate hardness (KH) Due No measure')
    const marks = [...renderedPage(rendered).matchAll(/data-due-status="(\w+)"/g)].map(
      ([, status]) => status
    )
    /**
     * On the card of each tile and on its mark; none for the GH.
     */
    assert.deepEqual(marks, ['stale', 'stale', 'due', 'due', 'due', 'due'])

    const dashboard = () => client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)
    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(dashboard)
    const service = await app.container.make(TrackedMeasureService)
    const two = await vivariumWith(user, 'Two', { no3: 20, ph: 20 })
    const withTwo = await countQueries(() =>
      client.get(`/vivariums/${two.id}`).withInertia().loginAs(user)
    )
    const codes = MEASURE_TYPES.filter((entry) => !entry.retired).map(({ code }) => code)
    for (const code of codes.filter((other) => !['no3', 'ph', 'gh', 'kh'].includes(other))) {
      await service.add(vivarium, code)
    }
    const tracked = await dueStatusesOf(client, user, vivarium)
    assert.isAtLeast(Object.keys(tracked).length, 15)
    assert.equal(await countQueries(dashboard), withTwo)
  })

  test('SCH-19 the chart page shows the level of the tracked measure beside the title, whatever the range, and none without duration or for an untracked type', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await vivariumWith(user, 'Tank', {
      no3: 10,
      ph: 40,
      gh: 400,
      kh: null,
      temperature: 400,
    })
    await setSchedule(vivarium, 'ph', { staleAfterDays: 30 })
    await setSchedule(vivarium, 'gh', {})
    const service = await app.container.make(TrackedMeasureService)
    await service.remove(vivarium, await trackedMeasureOf(vivarium, 'temperature'))

    const level = async (code: string, range: string) => {
      const response = await client
        .get(`/vivariums/${vivarium.id}/charts/${code}`)
        .qs({ range })
        .withInertia()
        .loginAs(user)
      response.assertStatus(200)
      return (response.inertiaProps.series as { dueStatus: string | null }).dueStatus
    }
    const marks = async (code: string, range: string) => {
      const page = renderedPage(
        await client.get(`/vivariums/${vivarium.id}/charts/${code}`).qs({ range }).loginAs(user)
      )
      const [, title] = page.match(/<h1[^>]*>.*?<\/h1>(.*?)<\/span>(?:<!--.*?-->)*<\/div>/s) ?? []
      return {
        statuses: [...page.matchAll(/data-due-status="(\w+)"/g)].map(([, status]) => status),
        besideTitle: textOf(title ?? ''),
      }
    }

    /**
     * The last value, 10 days ago, is out of a 7-day range, which has no
     * measure: the level does not come from the statistics.
     */
    assert.equal(await level('no3', '30d'), 'due')
    assert.equal(await level('no3', '7d'), 'due')
    assert.deepEqual(await marks('no3', '7d'), { statuses: ['due'], besideTitle: 'On target Due' })
    /**
     * Without bound, a staleness alone and a last value before the range.
     */
    assert.equal(await level('ph', '30d'), 'stale')
    assert.deepEqual(await marks('ph', '30d'), { statuses: ['stale'], besideTitle: 'Stale' })
    /**
     * Tracked, never measured, with a schedule.
     */
    assert.equal(await level('kh', '30d'), 'due')
    assert.deepEqual(await marks('kh', '30d'), { statuses: ['due'], besideTitle: 'Due' })
    /**
     * Without any duration, and no longer tracked.
     */
    assert.isNull(await level('gh', '30d'))
    assert.deepEqual(await marks('gh', '30d'), { statuses: [], besideTitle: '' })
    assert.isNull(await level('temperature', '30d'))
    assert.deepEqual(await marks('temperature', '30d'), { statuses: [], besideTitle: '' })
  })

  test('SCH-20 an archived vivarium has no level, on its dashboard nor on a chart, and has them again once unarchived', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await vivariumWith(user, 'Tank', { no3: 365, kh: null })
    const chartLevel = async () => {
      const response = await client
        .get(`/vivariums/${vivarium.id}/charts/no3`)
        .withInertia()
        .loginAs(user)
      return (response.inertiaProps.series as { dueStatus: string | null }).dueStatus
    }
    const pages = async () =>
      [
        renderedPage(await client.get(`/vivariums/${vivarium.id}`).loginAs(user)),
        renderedPage(await client.get(`/vivariums/${vivarium.id}/charts/no3`).loginAs(user)),
      ].join('')

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    assert.deepEqual(await dueStatusesOf(client, user, vivarium), { no3: null, kh: null })
    assert.isNull(await chartLevel())
    assert.notInclude(await pages(), 'data-due-status')

    const unarchived = await client
      .post(`/vivariums/${vivarium.id}/unarchive`)
      .withInertia()
      .header('referer', `/vivariums/${vivarium.id}`)
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)
    unarchived.assertHeader('location', `/vivariums/${vivarium.id}`)

    assert.deepEqual(await dueStatusesOf(client, user, vivarium), { no3: 'stale', kh: 'due' })
    assert.equal(await chartLevel(), 'stale')
    assert.include(await pages(), 'data-due-status="stale"')
  })

  test('SCH-21 the home page has a "To do" line per vivarium in service with a level, its stale types then those to measure, by their short label', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    /**
     * Tracked in this order: the pH and the KH are to measure, the NO₃
     * and the GH stale.
     */
    await vivariumWith(user, 'Mixed', { ph: 20, no3: 20, kh: 20, gh: 70 })
    await vivariumWith(user, 'Fine', { no3: 1, ph: 1 })
    await vivariumWith(user, 'Never measured', { temperature: 0, kh: null })
    const archived = await vivariumWith(user, 'Archived', { no3: 365 })
    await archived.merge({ archivedAt: DateTime.now() }).save()

    assert.deepEqual(await todoOf(client, user), [
      'Mixed stale=no3,gh due=ph,kh',
      'Never measured stale= due=kh',
    ])

    /**
     * As rendered by the server (SSR).
     */
    const rendered = await client.get('/').loginAs(user)
    assert.deepEqual(
      renderedTodo(rendered).map(({ text }) => text),
      ['Mixed stale: NO₃, GH due: pH, KH Reading', 'Never measured due: KH Reading']
    )
    assert.deepEqual(
      [...renderedPage(rendered).matchAll(/data-mark-line[^>]*>([^<]*)</g)].map(([, line]) => line),
      ['stale: NO₃, GH', 'due: pH, KH', 'due: KH']
    )
    assert.include(textOf(renderedPage(rendered)), 'To do')
  })

  test('SCH-22 the "To do" lines put the vivariums with a stale type first, each group by name; without any level the list is empty', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    await vivariumWith(user, 'Delta', { no3: 20 })
    await vivariumWith(user, 'Alpha', { no3: 10 })
    await vivariumWith(user, 'Charlie', { no3: 10 })
    await vivariumWith(user, 'Bravo', { no3: 20, ph: 20 })
    await vivariumWith(user, 'Echo', { no3: 1 })

    assert.deepEqual(await todoOf(client, user), [
      'Bravo stale=no3 due=ph',
      'Delta stale=no3 due=',
      'Alpha stale= due=no3',
      'Charlie stale= due=no3',
    ])

    const other = await UserFactory.create()
    await vivariumWith(other, 'Fine', { no3: 1, ph: 1 })
    assert.deepEqual(await todoOf(client, other), [])
    const rendered = await client.get('/').loginAs(other)
    assert.deepEqual(renderedTodo(rendered), [])
    assert.notInclude(textOf(renderedPage(rendered)), 'To do')
  })

  test('SCH-23 a member has the line of a vivarium shared with them, with the same types as its owner, until removed; never that of another user', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.create()
    const member = await UserFactory.create()
    const stranger = await UserFactory.create()
    const shared = await vivariumWith(owner, 'Shared', { no3: 20, ph: 20 })
    await vivariumWith(stranger, 'Foreign', { no3: 20 })
    const membership = await VivariumMember.create({ vivariumId: shared.id, userId: member.id })
    const line = 'Shared stale=no3 due=ph'

    assert.deepEqual(await todoOf(client, owner), [line])
    assert.deepEqual(await todoOf(client, member), [line])

    await membership.delete()
    assert.deepEqual(await todoOf(client, member), [])
    assert.deepEqual(await todoOf(client, owner), [line])
  })

  test('SCH-24 the number of queries of the home page is the same with 1 and 10 vivariums, and with 2 and 15 tracked measures each', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const first = await vivariumWith(user, 'A', { no3: 20, ph: 20 })
    const home = () => client.get('/').withInertia().loginAs(user)

    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(home)
    const withOne = await countQueries(home)

    const service = await app.container.make(TrackedMeasureService)
    const codes = MEASURE_TYPES.filter((entry) => !entry.retired).map(({ code }) => code)
    const others = codes.filter((code) => code !== 'no3' && code !== 'ph')
    for (const code of others) {
      await service.add(first, code)
    }
    for (const name of ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']) {
      const vivarium = await vivariumWith(user, name, { no3: 20, ph: 20 })
      for (const code of others) {
        await service.add(vivarium, code)
      }
    }

    assert.equal(await countQueries(home), withOne)
    const { vivariums, todo } = await homeProps(client, user)
    assert.lengthOf(vivariums, 10)
    assert.lengthOf(todo, 10)
    assert.isAtLeast(todo[0].dueTypes.length + todo[0].staleTypes.length, 15)
  })

  test('SCH-25 each "To do" line links to the dashboard of its vivarium with add=reading', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const first = await vivariumWith(user, 'First', { no3: 20 })
    const second = await vivariumWith(user, 'Second', { no3: 10 })

    const lines = renderedTodo(await client.get('/').loginAs(user))

    assert.deepEqual(
      lines.map(({ href }) => href),
      [`/vivariums/${first.id}?add=reading`, `/vivariums/${second.id}?add=reading`]
    )
    /**
     * The whole line is one link: none nested, nor any button.
     */
    const page = renderedPage(await client.get('/').loginAs(user))
    const [, list] = page.match(/<li[^>]*\sdata-todo[^>]*>([\s\S]*?)<\/li>/)!
    assert.lengthOf([...list.matchAll(/<a\s/g)], 1)
    assert.notInclude(list, '<button')
  })

  test('SCH-32 each card of the home page counts the stale tracked measures and those to measure, as many as the types of its line, zero without level', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    await vivariumWith(user, 'Mixed', { ph: 20, no3: 20, kh: 20, gh: 70, temperature: 5 })
    const fine = await vivariumWith(user, 'On target', { no3: 1, no2: 1 })
    await storeMeasures(fine, before(NOW, { minutes: 5 }), { no3: 10, no2: 0 })

    const { vivariums, todo } = await homeProps(client, user)

    assert.deepEqual(
      vivariums.map(({ name, dueCounts, statusCounts }) => [name, dueCounts, statusCounts]),
      [
        ['Mixed', { stale: 3, due: 2 }, { alert: 0, watch: 0 }],
        ['On target', { stale: 0, due: 0 }, { alert: 0, watch: 0 }],
      ]
    )
    assert.lengthOf(todo, 1)
    assert.lengthOf(todo[0].staleTypes, vivariums[0].dueCounts.stale)
    assert.lengthOf(todo[0].dueTypes, vivariums[0].dueCounts.due)

    /**
     * As rendered by the server (SSR): the text of the card, and what a
     * screen reader reads.
     */
    const text = textOf(renderedPage(await client.get('/').loginAs(user)))
    assert.include(text, '3 stale 3 stale parameters · 2 due 2 parameters due')
    assert.lengthOf(text.match(/parameters? due/g)!, 1)
  })
})
