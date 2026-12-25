import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import type { ApiClient } from '@japa/api-client'
import type { InertiaPages } from '@adonisjs/inertia/types'
import { expectStatus } from '#tests/helpers/assistants'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { AgendaService } from '#services/agenda_service'
import { ReadingService } from '#services/reading_service'
import { MeasureSeriesService } from '#services/measure_series_service'
import { postEntry, vivariumWithLog } from '#tests/helpers/log'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { countCalls, setSchedule, type HomeProps, type TileProps } from '#tests/helpers/schedule'
import { createDevice, freezeNow, sendMeasures, unfreezeNow } from '#tests/helpers/devices'
import {
  daysOf,
  dueOf,
  itemLabel,
  storePlanned,
  storeTask,
  todoUrl,
  type ItemProps,
} from '#tests/helpers/routine'

/**
 * The partial reloads of the pages that follow the changes
 * (docs/features/16-live-updates.md, "Pages qui se mettent à jour").
 */

function partialReload<Page extends keyof InertiaPages>(
  client: ApiClient,
  user: User,
  url: string,
  component: Page,
  props: (keyof InertiaPages[Page])[]
) {
  return client.get(url).withInertiaPartialReload(component, props).loginAs(user)
}

/**
 * Wednesday 9 December 2026, at noon in UTC.
 */
const NOW = '2026-12-09T12:00:00Z'

test.group('Live updates: partial reloads', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => unfreezeNow())

  test('LIV-16 a reload of the tiles computes neither the "Add" window nor what is due, one of what is due no tile, a reload of the series not the options of "Completes"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storeMeasures(vivarium, '2026-01-15T18:00:00Z', { ph: 7 })
    await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-01-01' }
    )
    const dashboard = () =>
      partialReload(client, user, `/vivariums/${vivarium.id}`, 'vivariums/show', ['tiles'])
    const chart = () =>
      partialReload(client, user, `/vivariums/${vivarium.id}/charts/ph`, 'charts/show', ['series'])

    let tiles: TileProps[] = []
    const fields = await countCalls(ReadingService, 'fieldTypes', async () => {
      const routines = await countCalls(AgendaService, 'routines', async () => {
        const response = await dashboard()
        response.assertStatus(200)
        tiles = response.inertiaProps.tiles as TileProps[]
        assert.notProperty(response.inertiaProps, 'agendaDue')
        assert.notProperty(response.inertiaProps, 'readingFields')
        assert.notProperty(response.inertiaProps, 'recurringTaskOptions')
      })
      assert.equal(routines, 0)
    })
    assert.equal(fields, 0)
    assert.deepEqual(
      tiles.map(({ last }) => last?.value),
      [7]
    )

    const tileCalls = await countCalls(MeasureSeriesService, 'tiles', async () => {
      const response = await partialReload(
        client,
        user,
        `/vivariums/${vivarium.id}`,
        'vivariums/show',
        ['agendaDue']
      )
      response.assertStatus(200)
      assert.isNotEmpty(dueOf(response.inertiaProps))
      assert.notProperty(response.inertiaProps, 'tiles')
    })
    assert.equal(tileCalls, 0)

    const routines = await countCalls(AgendaService, 'routines', async () => {
      const response = await chart()
      response.assertStatus(200)
      assert.property(response.inertiaProps, 'series')
      assert.notProperty(response.inertiaProps, 'plannedEntryOptions')
    })
    assert.equal(routines, 0)

    /**
     * The options are computed when asked for.
     */
    const asked = await countCalls(AgendaService, 'routines', async () => {
      const response = await partialReload(
        client,
        user,
        `/vivariums/${vivarium.id}/charts/ph`,
        'charts/show',
        ['recurringTaskOptions', 'plannedEntryOptions']
      )
      assert.lengthOf(response.inertiaProps.recurringTaskOptions as unknown[], 1)
    })
    assert.equal(asked, 1)
  })

  test('LIV-17 after a send of a sensor, the reloads of the home page, of the tiles and of what is due give the new values', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    await setSchedule(vivarium, 'temperature', { measureEveryDays: 1 })
    await storeMeasures(vivarium, DateTime.now().toUTC().minus({ days: 10 }).toISO()!, {
      temperature: 24,
    })
    const { token } = await createDevice(vivarium)

    const home = () => partialReload(client, user, '/', 'vivariums/index', ['vivariums', 'todo'])
    const tiles = () =>
      partialReload(client, user, `/vivariums/${vivarium.id}`, 'vivariums/show', [
        'tiles',
        'agendaDue',
      ])
    const due = () => partialReload(client, user, '/agenda', 'agenda/index', ['agendaDue'])
    const values = async () => {
      const [homeResponse, tilesResponse, dueResponse] = [await home(), await tiles(), await due()]
      const homeProps = homeResponse.inertiaProps as unknown as HomeProps
      const [tile] = tilesResponse.inertiaProps.tiles as TileProps[]
      return {
        card: homeProps.vivariums.map(({ lastDeviceMeasuredAt }) => lastDeviceMeasuredAt !== null),
        todo: homeProps.todo.map(({ dueCount }) => dueCount),
        tile: [tile.last?.value, tile.dueStatus],
        block: dueOf(tilesResponse.inertiaProps),
        due: dueOf(dueResponse.inertiaProps),
      }
    }

    assert.deepEqual(await values(), {
      card: [false],
      todo: [1],
      tile: [24, 'due'],
      block: ['measure temperature due'],
      due: ['measure temperature due'],
    })

    expectStatus(
      await sendMeasures(client, token, { measures: [{ type: 'temperature', value: 25.5 }] }),
      200
    )

    assert.deepEqual(await values(), {
      card: [true],
      todo: [],
      tile: [25.5, null],
      block: [],
      due: [],
    })
  })

  test('LIV-18 the partial reload of the days of the agenda replaces those shown, without a day emptied by a log entry', async ({
    client,
    assert,
  }) => {
    freezeNow(NOW)
    const { user, vivarium } = await vivariumWithLog()
    await storePlanned(vivarium, { category: 'maintenance', task: 'First' }, '2026-12-12')
    const second = { category: 'maintenance', task: 'Second' } as const
    const emptied = await storePlanned(vivarium, second, '2026-12-14')
    const later = await storePlanned(vivarium, second, '2027-01-20')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Third' }, '2027-02-20')
    const undated = await storePlanned(vivarium, second)

    const reload = async () => {
      const reloads = []
      for (const page of [
        { url: '/agenda', component: 'agenda/index' as const },
        { url: todoUrl(vivarium), component: 'todo/index' as const },
      ]) {
        const response = await partialReload(client, user, page.url, page.component, [
          'agendaWeek',
          'agendaLater',
          'agendaUndated',
        ])
        response.assertStatus(200)
        assert.isEmpty(response.body().mergeProps ?? [])
        assert.notProperty(response.inertiaProps, 'agendaDue')
        reloads.push({
          week: daysOf(response.inertiaProps, ['agendaWeek']),
          later: daysOf(response.inertiaProps, ['agendaLater']),
          undated: (response.inertiaProps.agendaUndated as ItemProps[]).map(itemLabel),
        })
      }
      assert.deepEqual(reloads[0], reloads[1])
      return reloads[0]
    }

    assert.deepEqual(await reload(), {
      week: ['2026-12-12: planned First upcoming:3', '2026-12-14: planned Second upcoming:5'],
      later: ['2027-01-20: planned Second upcoming:42', '2027-02-20: planned Third upcoming:73'],
      undated: ['planned Second'],
    })

    for (const { id } of [emptied, later, undated]) {
      await postEntry(client, user, vivarium, {
        ...second,
        occurredAt: '2026-12-09T10:00',
        plannedEntryId: id,
      })
    }
    assert.deepEqual(await reload(), {
      week: ['2026-12-12: planned First upcoming:3'],
      later: ['2027-02-20: planned Third upcoming:73'],
      undated: [],
    })
  })

  test('LIV-18 after midnight, the partial reload of the agenda gives the new date of today with its lines', async ({
    client,
    assert,
  }) => {
    freezeNow(NOW)
    const { user, vivarium } = await vivariumWithLog()
    await storePlanned(vivarium, { category: 'maintenance', task: 'First' }, '2026-12-10')

    const reload = async () => {
      const reloads = []
      for (const page of [
        { url: '/agenda', component: 'agenda/index' as const },
        { url: todoUrl(vivarium), component: 'todo/index' as const },
      ]) {
        const response = await partialReload(client, user, page.url, page.component, [
          'today',
          'agendaDue',
          'agendaWeek',
        ])
        const { today } = response.inertiaProps
        reloads.push({
          today,
          due: dueOf(response.inertiaProps),
          week: daysOf(response.inertiaProps, ['agendaWeek']),
        })
      }
      assert.deepEqual(reloads[0], reloads[1])
      return reloads[0]
    }

    assert.deepEqual(await reload(), {
      today: '2026-12-09',
      due: [],
      week: ['2026-12-10: planned First upcoming:1'],
    })
    freezeNow('2026-12-10T12:00:00Z')
    assert.deepEqual(await reload(), {
      today: '2026-12-10',
      due: ['planned First today:0'],
      week: [],
    })
  })
})
