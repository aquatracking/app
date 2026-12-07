import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import app from '@adonisjs/core/services/app'
import VivariumMember from '#models/vivarium_member'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { NO_SCHEDULE, NO_TARGET_RANGE, type Schedule } from '#models/tracked_measure'
import { MEASURE_TYPES, MeasureTypeCatalog } from '#catalog/measure_types'
import { UserFactory } from '#database/factories/user_factory'
import { MeasureTypeCatalogService } from '#services/measure_type_catalog_service'
import { createVivarium } from '#tests/helpers/vivariums'
import { vivariumTracking } from '#tests/helpers/measures'
import { fieldErrors, renderedPage, textOf } from '#tests/helpers/responses'
import {
  EMPTY_FORM,
  putRangesAndSchedule,
  saveRangesAndSchedule,
  scheduleOf,
  schedulesOf,
  setSchedule,
  trackedMeasureOf,
  trackedMeasuresPage,
} from '#tests/helpers/schedule'

/**
 * The durations of the schedule of a tracked measure, their validation
 * and their defaults (docs/features/14-measure-schedule.md).
 */

const NOT_A_DURATION = 'Enter a whole number of days, from 1 to 365'

test.group('Measure schedule: durations', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('SCH-1 saving a schedule keeps both durations and the four bounds, an empty field being a missing duration', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const temperature = await trackedMeasureOf(vivarium, 'temperature')

    const response = await saveRangesAndSchedule(client, user, vivarium, temperature.id, {
      alertMin: '22',
      targetMin: '24',
      targetMax: '26',
      alertMax: '28',
      measureEveryDays: ' 3 ',
      staleAfterDays: '10',
    })

    response.assertHeader('location', trackedMeasuresPage(vivarium))
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'Ranges and schedule of Temperature saved.',
    })
    const saved = await trackedMeasureOf(vivarium, 'temperature')
    assert.deepEqual(saved.schedule, { measureEveryDays: 3, staleAfterDays: 10 })
    assert.deepEqual(saved.targetRange, {
      alertMin: 22,
      targetMin: 24,
      targetMax: 26,
      alertMax: 28,
    })

    await saveRangesAndSchedule(client, user, vivarium, temperature.id, { targetMin: '25' })
    const emptied = await trackedMeasureOf(vivarium, 'temperature')
    assert.deepEqual(emptied.schedule, NO_SCHEDULE)
    assert.deepEqual(emptied.targetRange, { ...NO_TARGET_RANGE, targetMin: 25 })
  })

  test('SCH-2 a duration that is not a whole number from 1 to 365 is refused on its field, as is a request missing one of the six fields', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3'])
    const no3 = await trackedMeasureOf(vivarium, 'no3')
    const saved = { measureEveryDays: 7, staleAfterDays: 14 }

    for (const field of ['measureEveryDays', 'staleAfterDays'] as const) {
      for (const value of ['0', '366', '-1', '1,5', '7.0', 'abc']) {
        const response = await saveRangesAndSchedule(client, user, vivarium, no3.id, {
          targetMax: '10',
          [field]: value,
        })
        response.assertHeader('location', trackedMeasuresPage(vivarium))
        assert.deepEqual(fieldErrors(response, field), [NOT_A_DURATION], `${field} ${value}`)
        const unchanged = await trackedMeasureOf(vivarium, 'no3')
        assert.deepEqual(unchanged.schedule, saved, `${field} ${value}`)
        assert.equal(unchanged.targetMax, 25, `${field} ${value}`)
      }
    }

    for (const missing of Object.keys(EMPTY_FORM) as (keyof typeof EMPTY_FORM)[]) {
      const filled = { ...EMPTY_FORM, targetMax: '10', measureEveryDays: '3' }
      const form = Object.fromEntries(Object.entries(filled).filter(([field]) => field !== missing))
      const response = await putRangesAndSchedule(client, user, vivarium, no3.id, form)
      assert.deepEqual(fieldErrors(response, missing), ['This field is required'], missing)
      const unchanged = await trackedMeasureOf(vivarium, 'no3')
      assert.deepEqual(unchanged.schedule, saved, missing)
      assert.equal(unchanged.targetMax, 25, missing)
    }

    await saveRangesAndSchedule(client, user, vivarium, no3.id, {
      measureEveryDays: '1',
      staleAfterDays: '365',
    })
    assert.deepEqual(await scheduleOf(vivarium, 'no3'), {
      measureEveryDays: 1,
      staleAfterDays: 365,
    })
  })

  test('SCH-3 a schedule longer than the staleness is refused on the staleness field, by the route and by the database', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3'])
    const no3 = await trackedMeasureOf(vivarium, 'no3')

    const refused = await saveRangesAndSchedule(client, user, vivarium, no3.id, {
      measureEveryDays: '15',
      staleAfterDays: '14',
    })
    assert.deepEqual(fieldErrors(refused, 'staleAfterDays'), [
      'Enter a duration at least equal to "Measure every" (15 days)',
    ])
    assert.deepEqual(fieldErrors(refused, 'measureEveryDays'), [])
    assert.deepEqual(await scheduleOf(vivarium, 'no3'), { measureEveryDays: 7, staleAfterDays: 14 })

    for (const [form, schedule] of [
      [{ measureEveryDays: '10', staleAfterDays: '10' }, [10, 10]],
      [{ measureEveryDays: '20' }, [20, null]],
      [{ staleAfterDays: '5' }, [null, 5]],
    ] as const) {
      const response = await saveRangesAndSchedule(client, user, vivarium, no3.id, form)
      assert.deepEqual(response.flashMessages().inputErrorsBag, undefined, JSON.stringify(form))
      const { measureEveryDays, staleAfterDays } = await scheduleOf(vivarium, 'no3')
      assert.deepEqual([measureEveryDays, staleAfterDays], [...schedule])
    }

    /**
     * The database refuses them too. Each in a transaction of its own, a
     * savepoint of that of the test, which its failure would abort.
     */
    for (const durations of [
      { measure_every_days: 15, stale_after_days: 14 },
      { measure_every_days: 0, stale_after_days: null },
      { measure_every_days: 366, stale_after_days: null },
      { measure_every_days: null, stale_after_days: 0 },
      { measure_every_days: null, stale_after_days: 366 },
    ]) {
      await assert.rejects(
        () =>
          db.transaction((trx) =>
            trx.from('tracked_measures').where('id', no3.id).update(durations)
          ),
        /violates check constraint/
      )
    }
    for (const durations of [
      { measure_every_days: 1, stale_after_days: 1 },
      { measure_every_days: 365, stale_after_days: 365 },
    ]) {
      await db.from('tracked_measures').where('id', no3.id).update(durations)
    }
  })

  test('SCH-4 the schedule of an archived vivarium cannot change, a member is refused with a notification, another user gets a 404', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3'])
    const no3 = await trackedMeasureOf(vivarium, 'no3')
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    const stranger = await UserFactory.create()
    const form = { measureEveryDays: '3', staleAfterDays: '6' }
    const saved = { measureEveryDays: 7, staleAfterDays: 14 }

    const asMember = await saveRangesAndSchedule(client, member, vivarium, no3.id, form)
    asMember.assertHeader('location', trackedMeasuresPage(vivarium))
    asMember.assertFlashMessage('notification', {
      type: 'error',
      message: 'Reserved to the owner of the tank.',
    })
    assert.deepEqual(await scheduleOf(vivarium, 'no3'), saved)

    const asStranger = await saveRangesAndSchedule(client, stranger, vivarium, no3.id, form)
    asStranger.assertStatus(404)
    assert.deepEqual(await scheduleOf(vivarium, 'no3'), saved)

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    const archived = await saveRangesAndSchedule(client, user, vivarium, no3.id, form)
    archived.assertHeader('location', trackedMeasuresPage(vivarium))
    archived.assertFlashMessage('notification', {
      type: 'error',
      message: 'This tank is archived: unarchive it to change it.',
    })
    assert.deepEqual(await scheduleOf(vivarium, 'no3'), saved)
  })

  test('SCH-5 a new vivarium gets the default schedule of each of its tracked measures', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = {
      name: 'New',
      description: '',
      lengthCm: '',
      widthCm: '',
      heightCm: '',
      volumeLiters: '',
      startedOn: '2025-03-14',
    }
    await createVivarium(client, user, { ...form, kind: 'aquarium', waterType: 'fresh' })
    await createVivarium(client, user, { ...form, kind: 'aquarium', waterType: 'salt' })
    await createVivarium(client, user, { ...form, kind: 'terrarium', climate: 'desert' })
    const [fresh, salt, terrarium] = await Vivarium.query()
      .where('user_id', user.id)
      .orderBy('created_at')
      .orderBy('id')

    assert.deepEqual(await schedulesOf(fresh), {
      temperature: [1, 2],
      ph: [14, 30],
      gh: [30, 60],
      kh: [14, 30],
      no2: [30, 60],
      no3: [7, 14],
    })
    assert.deepEqual(await schedulesOf(salt), {
      temperature: [1, 2],
      ph: [14, 30],
      kh: [14, 30],
      no3: [7, 14],
      po4: [14, 30],
      salinity: [7, 14],
      ca: [14, 30],
      mg: [14, 30],
    })
    assert.deepEqual(await schedulesOf(terrarium), { temperature: [1, 2], humidity: [1, 2] })
  })

  test('SCH-6 adding a tracked measure gives it the default schedule of its type, none for the illuminance', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking([])
    const codes = ['conductivity', 'specific_gravity', 'nh3', 'fe', 'co2', 'illuminance']

    for (const code of codes) {
      const response = await client
        .post(trackedMeasuresPage(vivarium))
        .withInertia()
        .header('referer', trackedMeasuresPage(vivarium))
        .json({ code })
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)
      response.assertHeader('location', trackedMeasuresPage(vivarium))
    }

    assert.deepEqual(await schedulesOf(vivarium), {
      conductivity: [7, 14],
      specific_gravity: [7, 14],
      nh3: [30, 60],
      fe: [30, 60],
      co2: [30, 60],
      illuminance: [null, null],
    })
  })

  test('SCH-7 a tracked measure removed then added again gets the default schedule, not its former one', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3'])
    const no3 = await setSchedule(vivarium, 'no3', { measureEveryDays: 2, staleAfterDays: 3 })
    const send = (request: ReturnType<typeof client.post>) =>
      request
        .withInertia()
        .header('referer', trackedMeasuresPage(vivarium))
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)

    await send(client.delete(`${trackedMeasuresPage(vivarium)}/${no3.id}`))
    assert.deepEqual(await schedulesOf(vivarium), {})
    await send(client.post(trackedMeasuresPage(vivarium)).json({ code: 'no3' }))

    assert.deepEqual(await scheduleOf(vivarium, 'no3'), { measureEveryDays: 7, staleAfterDays: 14 })
  })

  test('SCH-8 changing the catalog, the water type or the climate leaves the saved schedules unchanged', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = {
      name: 'Marsh',
      description: '',
      lengthCm: '',
      widthCm: '',
      heightCm: '',
      volumeLiters: '',
      startedOn: '2025-03-14',
    }
    await createVivarium(client, user, {
      ...form,
      kind: 'paludarium',
      waterType: 'fresh',
      climate: 'tropical',
    })
    const vivarium = await Vivarium.findByOrFail('user_id', user.id)
    await setSchedule(vivarium, 'ph', { measureEveryDays: 3 })
    const saved = await schedulesOf(vivarium)
    assert.deepInclude(saved, { ph: [3, null], no3: [7, 14], humidity: [1, 2] })

    const changed: Schedule = { measureEveryDays: 2, staleAfterDays: 4 }
    app.container.swap(
      MeasureTypeCatalog,
      () => new MeasureTypeCatalog(MEASURE_TYPES.map((entry) => ({ ...entry, schedule: changed })))
    )
    try {
      const catalogService = await app.container.make(MeasureTypeCatalogService)
      await catalogService.synchronize()
      const response = await client
        .put(`/vivariums/${vivarium.id}`)
        .withInertia()
        .header('referer', `/vivariums/${vivarium.id}/edit`)
        .form({ ...form, waterType: 'salt', climate: 'temperate' })
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)
      response.assertHeader('location', `/vivariums/${vivarium.id}/edit`)
    } finally {
      app.container.restore(MeasureTypeCatalog)
    }

    await vivarium.refresh()
    assert.equal(vivarium.waterType, 'salt')
    assert.equal(vivarium.climate, 'temperate')
    assert.deepEqual(await schedulesOf(vivarium), saved)
  })

  test('SCH-9 the tracked measures page gives each one its schedule and the default one of its type, none for the illuminance', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3', 'temperature', 'ph', 'illuminance'])
    await setSchedule(vivarium, 'temperature', { measureEveryDays: 1 })
    await setSchedule(vivarium, 'ph', { staleAfterDays: 30 })

    const response = await client.get(trackedMeasuresPage(vivarium)).withInertia().loginAs(user)

    const props = response.inertiaProps as {
      trackedMeasures: {
        measureType: { code: string }
        schedule: Schedule
        defaultSchedule: Schedule
      }[]
    }
    assert.deepEqual(
      props.trackedMeasures.map(({ measureType, schedule, defaultSchedule }) => [
        measureType.code,
        schedule,
        defaultSchedule,
      ]),
      [
        [
          'no3',
          { measureEveryDays: 7, staleAfterDays: 14 },
          { measureEveryDays: 7, staleAfterDays: 14 },
        ],
        [
          'temperature',
          { measureEveryDays: 1, staleAfterDays: null },
          { measureEveryDays: 1, staleAfterDays: 2 },
        ],
        [
          'ph',
          { measureEveryDays: null, staleAfterDays: 30 },
          { measureEveryDays: 14, staleAfterDays: 30 },
        ],
        ['illuminance', NO_SCHEDULE, NO_SCHEDULE],
      ]
    )

    /**
     * As rendered by the server (SSR): the durations after the ranges.
     */
    const rendered = await client.get(trackedMeasuresPage(vivarium)).loginAs(user)
    const lines = [...renderedPage(rendered).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(
      ([, line]) => textOf(line)
    )
    const lineOf = (label: string) => lines.find((line) => line.startsWith(label))
    assert.include(
      lineOf('Nitrate'),
      'target ≤ 25 · alert ≤ 50 mg/L · every 7 days · stale after 14 days'
    )
    assert.include(lineOf('Temperature'), 'No range · every day')
    assert.include(lineOf('pH'), 'No range · stale after 30 days')
    assert.match(lineOf('Illuminance')!, /No range$/)
    assert.include(textOf(renderedPage(rendered)), 'Order, ranges and schedule')
  })
})
