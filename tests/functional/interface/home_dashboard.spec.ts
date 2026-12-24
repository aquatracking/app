import { test } from '@japa/runner'
import type User from '#models/user'
import { NO_TARGET_RANGE } from '#models/tracked_measure'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import { DeviceService } from '#services/device_service'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { postEntry } from '#tests/helpers/log'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { createDevice, freezeNow, storeDeviceMeasures, unfreezeNow } from '#tests/helpers/devices'
import {
  before,
  countQueries,
  homeProps,
  renderedTiles,
  renderedTodo,
  setRange,
  type TileProps,
} from '#tests/helpers/schedule'
import {
  dueOf,
  sendForm,
  storeLinked,
  storePlanned,
  storeTask,
  tasksUrl,
  todoProps,
} from '#tests/helpers/routine'

/**
 * The home page and the dashboard (docs/features/19-interface-redesign.md,
 * "Accueil", "Tableau de bord").
 */

/**
 * Wednesday 9 December 2026, at noon in UTC.
 */
const NOW = '2026-12-09T12:00:00Z'

async function named(user: User, name: string, codes: string[]) {
  const { vivarium } = await vivariumTracking(codes, user)
  await vivarium.merge({ name }).save()
  return vivarium
}

/**
 * The block "To do" of the dashboard as rendered by the server (SSR).
 */
function renderedDue(page: string) {
  return textOf(page.match(/<section[^>]*\sdata-due[^>]*>([\s\S]*?)<\/section>/)![1])
}

/**
 * The number of main titles of a page as rendered by the server (SSR).
 */
function mainTitles(page: string) {
  return [...page.matchAll(/<h1[\s>]/g)].length
}

test.group('Interface: home page', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('UIX-14 a card gives the number of parameters out of limits and to watch, or that all is on target, neither without a range nor with a stale one', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const range = { alertMin: 5, targetMin: 6, targetMax: 7, alertMax: 8 }
    /**
     * pH: to measure after 14 days, stale after 30.
     */
    const vivariumAt = async (
      name: string,
      values: Record<string, number>,
      ages: Record<string, number> = {}
    ) => {
      const vivarium = await named(user, name, ['ph', 'kh', 'gh'])
      for (const code of ['ph', 'kh', 'gh']) {
        await setRange(vivarium, code, code === 'gh' ? {} : range)
        if (code in values) {
          await storeMeasures(vivarium, before(NOW, { days: ages[code] ?? 1 }), {
            [code]: values[code],
          })
        }
      }
      return vivarium
    }
    await vivariumAt('A off', { ph: 9, kh: 7.5, gh: 7 })
    await vivariumAt('B fine', { ph: 6.5, kh: 7, gh: 7 })
    await vivariumAt('C fine, one never measured', { ph: 6.5 })
    await vivariumAt('D fine, one due', { ph: 6.5, kh: 7 }, { ph: 20 })
    await vivariumAt('E one stale', { ph: 6.5, kh: 7 }, { ph: 40 })
    await vivariumAt('F without range', { gh: 7 })
    await vivariumAt('G never measured', {})
    await vivariumAt('H fine, one stale without range', { ph: 6.5, gh: 7 }, { gh: 90 })

    const { vivariums } = await homeProps(client, user)

    assert.deepEqual(
      vivariums.map(({ name, statusCounts, allOnTarget }) => [
        name,
        statusCounts.alert,
        statusCounts.watch,
        allOnTarget,
      ]),
      [
        ['A off', 1, 1, false],
        ['B fine', 0, 0, true],
        ['C fine, one never measured', 0, 0, true],
        ['D fine, one due', 0, 0, true],
        ['E one stale', 0, 0, false],
        ['F without range', 0, 0, false],
        ['G never measured', 0, 0, false],
        ['H fine, one stale without range', 0, 0, true],
      ]
    )
    /**
     * As rendered by the server (SSR).
     */
    const page = renderedPage(await client.get('/').loginAs(user))
    assert.equal(mainTitles(page), 1)
    const text = textOf(page)
    assert.include(text, '8 tanks in service')
    assert.include(text, '1 out of limits')
    assert.include(text, '1 to watch')
    assert.lengthOf(text.match(/Everything is on target/g)!, 4)
  })

  test('UIX-14 a card gives the instant of the most recent measure of the active sensors, apart from the last reading, and none without an active sensor or a measure', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(DeviceService)
    const sensors = await named(user, 'A sensors', ['ph'])
    const { device: older } = await createDevice(sensors, 'Older')
    const { device: newer } = await createDevice(sensors, 'Newer')
    const { device: disabled } = await createDevice(sensors, 'Disabled')
    await createDevice(sensors, 'Silent')
    await storeDeviceMeasures(older, before(NOW, { minutes: 60 }), { ph: 7 })
    await storeDeviceMeasures(newer, before(NOW, { minutes: 30 }), { ph: 7 })
    await storeDeviceMeasures(newer, before(NOW, { minutes: 12 }), { ph: 7 })
    await storeDeviceMeasures(disabled, before(NOW, { minutes: 1 }), { ph: 7 })
    await service.disable(await disabled.refresh())
    await storeMeasures(sensors, before(NOW, { days: 2 }), { ph: 7 })
    const inactive = await named(user, 'B only disabled', ['ph'])
    const { device: stopped } = await createDevice(inactive)
    await storeDeviceMeasures(stopped, before(NOW, { minutes: 5 }), { ph: 7 })
    await service.disable(await stopped.refresh())
    await createDevice(await named(user, 'C no measure', ['ph']))
    const readings = await named(user, 'D readings', ['ph'])
    await storeMeasures(readings, before(NOW, { days: 3 }), { ph: 7 })

    const { vivariums } = await homeProps(client, user)

    const at = (instant: string) => new Date(instant).toISOString()
    assert.deepEqual(
      vivariums.map((card) => [card.name, card.lastDeviceMeasuredAt, card.lastMeasuredAt]),
      [
        ['A sensors', at(before(NOW, { minutes: 12 })), at(before(NOW, { days: 2 }))],
        ['B only disabled', null, null],
        ['C no measure', null, null],
        ['D readings', null, at(before(NOW, { days: 3 }))],
      ]
    )
    const page = renderedPage(await client.get('/').loginAs(user))
    assert.lengthOf([...page.matchAll(/data-last-device-measure/g)], 1)
  })

  test('UIX-15 a "To do" line gives the number of overdue tasks with the longest delay, then what is stale, without titles nor zeros', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await named(user, 'Shrimps', ['ph'])
    await storeMeasures(vivarium, before(NOW, { days: 40 }), { ph: 7 })
    await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'month', monthDay: 29, startsOn: '2026-10-29' }
    )
    await storePlanned(
      vivarium,
      { category: 'maintenance', task: 'Rinse the filter' },
      '2026-12-06'
    )

    const { todo } = await homeProps(client, user)

    assert.lengthOf(todo, 1)
    assert.deepInclude(todo[0], {
      name: 'Shrimps',
      overdueCount: 2,
      overdueDays: 41,
      todayCount: 0,
      staleCount: 1,
      dueCount: 0,
    })
    assert.deepEqual(renderedTodo(await client.get('/').loginAs(user)), [
      { href: `/vivariums/${vivarium.id}/todo`, text: 'Shrimps 2 overdue · 41 d 1 stale See' },
    ])
    await user.merge({ locale: 'fr' }).save()
    const [line] = renderedTodo(await client.get('/').loginAs(user))
    assert.equal(line.text, 'Shrimps 2 en retard · 41 j 1 périmée Voir')
  })

  test('UIX-16 the home page makes the same number of queries with 1 and 10 vivariums, sensors and tasks included', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const fill = async (count: number) => {
      for (let index = 0; index < count; index++) {
        const { vivarium } = await vivariumTracking(['ph', 'no3'], user)
        for (const [age, name] of ['One', 'Two'].entries()) {
          const { device } = await createDevice(vivarium, name)
          await storeDeviceMeasures(device, before(NOW, { minutes: age + 1 }), { ph: 7 })
        }
        await storeMeasures(vivarium, before(NOW, { days: 40 }), { no3: 10 })
        await storePlanned(vivarium, { category: 'pruning' }, '2026-12-08')
      }
    }
    const home = () => client.get('/').withInertia().loginAs(user)

    await fill(1)
    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(home)
    const withOne = await countQueries(home)
    await fill(9)

    assert.equal(await countQueries(home), withOne)
    const { vivariums, todo } = await homeProps(client, user)
    assert.lengthOf(vivariums, 10)
    assert.lengthOf(todo, 10)
  })
})

test.group('Interface: dashboard', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('UIX-17 a tile gives its target range, one bound or two, else "No target range", alert limits alone included', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph', 'kh', 'gh', 'no3'])
    const ranges = {
      temperature: { targetMin: 24, targetMax: 26 },
      ph: { targetMin: 5 },
      kh: { targetMax: 25 },
      gh: { alertMin: 2, alertMax: 20 },
      no3: {},
    }
    for (const [code, range] of Object.entries(ranges)) {
      await setRange(vivarium, code, range)
      await storeMeasures(vivarium, before(NOW, { days: 2 }), { [code]: 10 })
    }
    const url = `/vivariums/${vivarium.id}`

    const response = await client.get(url).withInertia().loginAs(user)

    assert.deepEqual(
      Object.fromEntries(
        (response.inertiaProps.tiles as TileProps[]).map(({ measureType, targetRange }) => [
          measureType.code,
          targetRange,
        ])
      ),
      Object.fromEntries(
        Object.entries(ranges).map(([code, range]) => [code, { ...NO_TARGET_RANGE, ...range }])
      )
    )
    const tiles = renderedTiles(await client.get(url).loginAs(user))
    assert.include(tiles.temperature, 'target 24 to 26')
    assert.include(tiles.ph, 'target ≥ 5')
    assert.include(tiles.kh, 'target ≤ 25')
    assert.include(tiles.gh, 'No target range')
    assert.include(tiles.no3, 'No target range')
  })

  test('CHT-2 a tile shortens its age, but writes the months in full', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumTracking(['ph', 'kh'], user)
    await storeMeasures(vivarium, before(NOW, { days: 3 }), { ph: 7 })
    await storeMeasures(vivarium, before(NOW, { days: 61 }), { kh: 5 })

    const tiles = renderedTiles(await client.get(`/vivariums/${vivarium.id}`).loginAs(user))

    assert.include(tiles.ph, 'il y a 3 j ')
    assert.include(tiles.kh, 'il y a 2 mois')
  })

  test('UIX-17 a tile gives its target range to its sparkline as a band, cut at the edge, up to it without a bound, and none without a range', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph', 'kh', 'gh', 'no3'])
    await setRange(vivarium, 'temperature', { targetMin: 15, targetMax: 25 })
    await setRange(vivarium, 'ph', { targetMin: 7 })
    await setRange(vivarium, 'kh', { targetMax: 10 })
    await setRange(vivarium, 'gh', { targetMin: 90, targetMax: 95 })
    await setRange(vivarium, 'no3', {})
    const values = { temperature: [20, 30], ph: [6, 8], kh: [5, 15], gh: [5, 15], no3: [5, 15] }
    for (const [index, days] of [10, 2].entries()) {
      await storeMeasures(
        vivarium,
        before(NOW, { days }),
        Object.fromEntries(Object.entries(values).map(([code, pair]) => [code, pair[index]]))
      )
    }
    const url = `/vivariums/${vivarium.id}`

    const page = renderedPage(await client.get(url).loginAs(user))

    /**
     * Edges from the top of the value axis, in percent.
     */
    const bands = Object.fromEntries(
      [...page.matchAll(/href="[^"]*\/charts\/(\w+)"(.*?)<\/a>/gs)].map(([, code, tile]) => [
        code,
        tile.match(/data-band="([^"]*)"/)?.[1] ?? null,
      ])
    )
    assert.deepEqual(bands, {
      temperature: '50.0 100.0',
      ph: '0.0 50.0',
      kh: '50.0 100.0',
      gh: null,
      no3: null,
    })
  })

  test('UIX-18 the dashboard gives what is due on its vivarium in the order of its "To do" page, and nothing of another one', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'no3'])
    await storeMeasures(vivarium, before(NOW, { days: 20 }), { ph: 7, no3: 10 })
    await storePlanned(vivarium, { category: 'maintenance', task: 'Today' }, '2026-12-09')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Late' }, '2026-12-06')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Later' }, '2026-12-10')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Undated' })
    await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Oldest' },
      { frequency: 'month', monthDay: 29, startsOn: '2026-10-29' }
    )
    const other = await named(user, 'Other', ['kh'])
    await storePlanned(other, { category: 'maintenance', task: 'Elsewhere' }, '2026-12-01')
    const url = `/vivariums/${vivarium.id}`

    const response = await client.get(url).withInertia().loginAs(user)

    const due = dueOf(response.inertiaProps)
    assert.deepEqual(due, [
      'recurring Oldest overdue:41',
      'planned Late overdue:3',
      'planned Today today:0',
      'measure no3 stale',
      'measure ph due',
    ])
    assert.deepEqual(due, dueOf(await todoProps(client, user, vivarium)))
    /**
     * As rendered by the server (SSR).
     */
    const page = renderedPage(await client.get(url).loginAs(user))
    const block = renderedDue(page)
    assert.match(block, /^To do See all .*Oldest.*Late.*Today.*NO₃.*pH/)
    assert.notInclude(block, 'Elsewhere')
    /**
     * Every line opens its window: "Done" or a reading.
     */
    const labels = [...page.matchAll(/aria-label="((?:Done|Reading): [^"]*)"/g)].map(([, l]) => l)
    assert.deepEqual(labels, [
      'Done: Oldest',
      'Done: Late',
      'Done: Today',
      'Reading: Nitrate (NO₃)',
      'Reading: pH',
    ])
    assert.include(block, '41 d overdue')
    assert.equal(mainTitles(page), 1)

    const { vivarium: calm } = await vivariumTracking([], user)
    const nothing = renderedPage(await client.get(`/vivariums/${calm.id}`).loginAs(user))
    assert.equal(renderedDue(nothing), 'To do See all Nothing to do today')
  })

  test('UIX-18 "Done" and "Drop" from the dashboard lead back to it, what is done is no longer due', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking([])
    const planned = await storePlanned(vivarium, { category: 'pruning' }, '2026-12-08')
    const task = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'day', startsOn: '2026-12-09' }
    )
    const url = `/vivariums/${vivarium.id}`

    const done = await postEntry(
      client,
      user,
      vivarium,
      { category: 'pruning', occurredAt: '2026-12-09T10:00', plannedEntryId: planned.id },
      { from: 'dashboard' }
    )
    done.assertHeader('location', url)
    const left = await client.get(url).withInertia().loginAs(user)
    assert.deepEqual(dueOf(left.inertiaProps).length, 1)

    const dropped = await sendForm(
      client,
      user,
      'delete',
      `${tasksUrl(vivarium, task)}?from=dashboard`
    )
    dropped.assertHeader('location', url)
  })

  test('UIX-18 the dashboard makes the same number of queries with 1 and 10 tasks', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const fill = async (count: number) => {
      for (let index = 0; index < count; index++) {
        const task = await storeTask(
          vivarium,
          { category: 'pruning' },
          { frequency: 'day', startsOn: '2026-12-01' }
        )
        await storeLinked(vivarium, task, '2026-12-05T10:00:00Z')
        await storePlanned(vivarium, { category: 'pruning' }, '2026-12-08')
      }
    }
    const dashboard = () => client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)

    await fill(1)
    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(dashboard)
    const withOne = await countQueries(dashboard)
    await fill(9)

    assert.equal(await countQueries(dashboard), withOne)
    const response = await dashboard()
    assert.lengthOf(dueOf(response.inertiaProps), 21)
  })

  test('UIX-19 on an archived vivarium, nothing is due and the block says there is no due date', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storePlanned(vivarium, { category: 'pruning' }, '2026-12-01')
    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    const url = `/vivariums/${vivarium.id}`

    const response = await client.get(url).withInertia().loginAs(user)

    assert.deepEqual(dueOf(response.inertiaProps), [])
    const block = renderedDue(renderedPage(await client.get(url).loginAs(user)))
    assert.equal(block, 'To do See all Archived tank: no due date')
  })
})
