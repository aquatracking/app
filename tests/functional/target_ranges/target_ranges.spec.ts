import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type User from '#models/user'
import Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import app from '@adonisjs/core/services/app'
import type { ApiClient } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { MEASURE_TYPES, MeasureTypeCatalog } from '#catalog/measure_types'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { MeasureSeriesService } from '#services/measure_series_service'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import TrackedMeasure, { NO_TARGET_RANGE, type TargetRange } from '#models/tracked_measure'
import { callTool, connectApp, listTools } from '#tests/helpers/assistants'
import { createVivarium, sendDuringArchiving } from '#tests/helpers/vivariums'
import { fieldErrors, renderedPage, textOf } from '#tests/helpers/responses'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { daysAgo } from '#tests/helpers/dates'

/**
 * Target range and alert limits of tracked measures
 * (docs/features/10-target-ranges.md).
 */

type Form = Partial<Record<keyof TargetRange, string>>

/**
 * The form always sends the four bounds and the two durations of the
 * schedule (docs/features/14-measure-schedule.md), left empty here.
 */
const EMPTY_FORM = {
  alertMin: '',
  targetMin: '',
  targetMax: '',
  alertMax: '',
  measureEveryDays: '',
  staleAfterDays: '',
}

function rangesPage(vivarium: Vivarium) {
  return `/vivariums/${vivarium.id}/tracked-measures`
}

function saveRange(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  trackedMeasureId: string,
  form: Form
) {
  return client
    .put(`${rangesPage(vivarium)}/${trackedMeasureId}`)
    .withInertia()
    .header('referer', rangesPage(vivarium))
    .form({ ...EMPTY_FORM, ...form })
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

/**
 * The tracked measure of a type on a vivarium, as stored.
 */
async function trackedMeasureOf(vivarium: Vivarium, code: string) {
  return TrackedMeasure.query()
    .where('vivarium_id', vivarium.id)
    .whereHas('measureType', (query) => query.where('code', code))
    .preload('measureType')
    .firstOrFail()
}

async function rangeOf(vivarium: Vivarium, code: string) {
  const trackedMeasure = await trackedMeasureOf(vivarium, code)
  return trackedMeasure.targetRange
}

async function setRange(vivarium: Vivarium, code: string, range: Partial<TargetRange>) {
  const trackedMeasure = await trackedMeasureOf(vivarium, code)
  const service = await app.container.make(TrackedMeasureService)
  await service.setRangesAndSchedule(vivarium, trackedMeasure, {
    ...trackedMeasure.schedule,
    ...NO_TARGET_RANGE,
    ...range,
  })
  return trackedMeasure
}

/**
 * The status of the tile of a type, from the dashboard service.
 */
async function statusOf(vivarium: Vivarium, code: string) {
  const service = await app.container.make(MeasureSeriesService)
  const tiles = await service.tiles(vivarium, { timezone: 'UTC' })
  return tiles.find(({ measureType }) => measureType.code === code)!.status
}

/**
 * Counts the queries of a request.
 */
async function countQueries(send: () => PromiseLike<unknown>) {
  let queries = 0
  const count = () => queries++
  db.connection().getWriteClient().on('query', count)
  await send()
  db.connection().getWriteClient().off('query', count)
  return queries
}

test.group('Target ranges', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('TGT-1 saving ranges keeps them, an empty field being a missing bound', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const temperature = await trackedMeasureOf(vivarium, 'temperature')

    const response = await saveRange(client, user, vivarium, temperature.id, {
      alertMin: '24',
      targetMin: '25',
      targetMax: '26,5',
    })

    response.assertHeader('location', rangesPage(vivarium))
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'Ranges and schedule of Temperature saved.',
    })
    assert.deepEqual(await rangeOf(vivarium, 'temperature'), {
      alertMin: 24,
      targetMin: 25,
      targetMax: 26.5,
      alertMax: null,
    })

    await saveRange(client, user, vivarium, temperature.id, { targetMax: '26' })
    assert.deepEqual(await rangeOf(vivarium, 'temperature'), {
      ...NO_TARGET_RANGE,
      targetMax: 26,
    })
  })

  test('TGT-2 bounds out of order are refused on the field concerned, equal ones are accepted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const temperature = await setRange(vivarium, 'temperature', { targetMin: 25, targetMax: 26 })

    for (const [form, field, message] of [
      [
        { targetMin: '27', targetMax: '26' },
        'targetMax',
        'Enter a value at least equal to the bottom of the target range (27)',
      ],
      [
        { targetMin: '25', targetMax: '26', alertMax: '25.5' },
        'alertMax',
        'Enter a value at least equal to the top of the target range (26)',
      ],
      [
        { alertMin: '28', alertMax: '24' },
        'alertMax',
        'Enter a value at least equal to the lower alert limit (28)',
      ],
      [
        { alertMin: '25.5', targetMin: '25' },
        'targetMin',
        'Enter a value at least equal to the lower alert limit (25.5)',
      ],
    ] as const) {
      const response = await saveRange(client, user, vivarium, temperature.id, form)
      response.assertHeader('location', rangesPage(vivarium))
      assert.deepEqual(fieldErrors(response, field), [message], JSON.stringify(form))
      assert.deepEqual(await rangeOf(vivarium, 'temperature'), {
        ...NO_TARGET_RANGE,
        targetMin: 25,
        targetMax: 26,
      })
    }

    await saveRange(client, user, vivarium, temperature.id, {
      alertMin: '8',
      targetMin: '8',
      targetMax: '8',
      alertMax: '8',
    })
    assert.deepEqual(await rangeOf(vivarium, 'temperature'), {
      alertMin: 8,
      targetMin: 8,
      targetMax: 8,
      alertMax: 8,
    })

    /**
     * The database refuses it too, whatever the bounds missing between.
     */
    await assert.rejects(() =>
      db
        .from('tracked_measures')
        .where('id', temperature.id)
        .update({ alert_min: 30, target_min: null, target_max: null, alert_max: 20 })
    )
  })

  test('TGT-3 a bound outside the bounds of plausibility or with too many decimals is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const temperature = await trackedMeasureOf(vivarium, 'temperature')

    const outside = await saveRange(client, user, vivarium, temperature.id, { alertMax: '61' })
    assert.deepEqual(fieldErrors(outside, 'alertMax'), ['Enter a number between -10 and 60'])
    const decimals = await saveRange(client, user, vivarium, temperature.id, {
      targetMin: '25.25',
    })
    assert.deepEqual(fieldErrors(decimals, 'targetMin'), ['Enter at most 1 decimal'])
    const text = await saveRange(client, user, vivarium, temperature.id, { targetMin: 'hot' })
    assert.deepEqual(fieldErrors(text, 'targetMin'), ['Enter a number'])
    assert.deepEqual(await rangeOf(vivarium, 'temperature'), NO_TARGET_RANGE)

    await saveRange(client, user, vivarium, temperature.id, { targetMin: '0,10' })
    assert.deepEqual(await rangeOf(vivarium, 'temperature'), {
      ...NO_TARGET_RANGE,
      targetMin: 0.1,
    })
  })

  test('TGT-4 the ranges of an archived vivarium cannot change', async ({ client, assert }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const temperature = await trackedMeasureOf(vivarium, 'temperature')
    await vivarium.merge({ archivedAt: DateTime.now() }).save()

    const response = await saveRange(client, user, vivarium, temperature.id, { targetMin: '25' })

    response.assertHeader('location', rangesPage(vivarium))
    response.assertFlashMessage('notification', {
      type: 'error',
      message: 'This tank is archived: unarchive it to change it.',
    })
    assert.deepEqual(await rangeOf(vivarium, 'temperature'), NO_TARGET_RANGE)
  })

  test('TGT-5 the route answers 404 for another user and for a tracked measure of another vivarium', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const temperature = await trackedMeasureOf(vivarium, 'temperature')
    const { user, vivarium: mine } = await vivariumTracking(['ph'])

    const ofAnotherUser = await saveRange(client, user, vivarium, temperature.id, {
      targetMin: '25',
    })
    const ofAnotherVivarium = await saveRange(client, user, mine, temperature.id, {
      targetMin: '25',
    })

    ofAnotherUser.assertStatus(404)
    ofAnotherVivarium.assertStatus(404)
    assert.deepEqual(await rangeOf(vivarium, 'temperature'), NO_TARGET_RANGE)
  })

  test('TGT-6 the status of the last value against a target range and alert limits, bounds included', async ({
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    await setRange(vivarium, 'temperature', {
      alertMin: 24,
      targetMin: 25,
      targetMax: 26,
      alertMax: 28,
    })

    const expected = [
      [25, 'on_target'],
      [26, 'on_target'],
      [24, 'watch'],
      [26.5, 'watch'],
      [23.9, 'alert'],
      [28.1, 'alert'],
    ] as const
    for (const [index, [value, status]] of expected.entries()) {
      await storeMeasures(
        vivarium,
        DateTime.utc()
          .minus({ hours: 10 - index })
          .startOf('minute')
          .toISO()!,
        { temperature: value }
      )
      assert.equal(await statusOf(vivarium, 'temperature'), status, String(value))
    }
  })

  test('TGT-7 a missing bound does not limit its side; without any bound or value, no status', async ({
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['no2', 'temperature', 'kh', 'ph'])
    await setRange(vivarium, 'no2', { alertMax: 0.1 })
    await setRange(vivarium, 'temperature', { targetMin: 25, targetMax: 26 })
    await setRange(vivarium, 'kh', NO_TARGET_RANGE)
    await setRange(vivarium, 'ph', { targetMin: 6.5 })

    await storeMeasures(vivarium, daysAgo(2), { no2: 0, temperature: 30, kh: 6 })
    assert.equal(await statusOf(vivarium, 'no2'), 'on_target')
    assert.equal(await statusOf(vivarium, 'temperature'), 'watch')
    assert.isNull(await statusOf(vivarium, 'kh'))
    assert.isNull(await statusOf(vivarium, 'ph'))

    await storeMeasures(vivarium, daysAgo(1), { no2: 0.2 })
    assert.equal(await statusOf(vivarium, 'no2'), 'alert')
  })

  test('TGT-8 a new vivarium gets the recommended ranges of its water type only', async ({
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

    assert.deepEqual(await rangeOf(fresh, 'no2'), {
      ...NO_TARGET_RANGE,
      targetMax: 0,
      alertMax: 0.1,
    })
    assert.deepEqual(await rangeOf(fresh, 'no3'), {
      ...NO_TARGET_RANGE,
      targetMax: 25,
      alertMax: 50,
    })
    for (const code of ['temperature', 'ph', 'gh', 'kh']) {
      assert.deepEqual(await rangeOf(fresh, code), NO_TARGET_RANGE, code)
    }
    assert.deepEqual(await rangeOf(salt, 'salinity'), {
      alertMin: 32,
      targetMin: 34,
      targetMax: 35,
      alertMax: 37,
    })
    for (const code of ['ph', 'kh', 'no3', 'po4', 'ca', 'mg']) {
      assert.deepEqual(await rangeOf(salt, code), NO_TARGET_RANGE, code)
    }
    for (const code of ['temperature', 'humidity']) {
      assert.deepEqual(await rangeOf(terrarium, code), NO_TARGET_RANGE, code)
    }
  })

  test('TGT-9 adding a tracked measure gives it its recommended range', async ({ assert }) => {
    const { user, vivarium: fresh } = await vivariumTracking(['nh3'])
    const salt = await VivariumFactory.merge({ userId: user.id, waterType: 'salt' }).create()
    const service = await app.container.make(TrackedMeasureService)
    await service.add(salt, 'specific_gravity')

    assert.deepEqual(await rangeOf(fresh, 'nh3'), {
      ...NO_TARGET_RANGE,
      targetMax: 0,
      alertMax: 0.25,
    })
    assert.deepEqual(await rangeOf(salt, 'specific_gravity'), {
      alertMin: 1.022,
      targetMin: 1.025,
      targetMax: 1.026,
      alertMax: 1.028,
    })
  })

  test('TGT-10 changing the catalog or the water type leaves the saved ranges unchanged', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3'])
    const saved = await rangeOf(vivarium, 'no3')
    app.container.swap(
      MeasureTypeCatalog,
      () =>
        new MeasureTypeCatalog(
          MEASURE_TYPES.map((entry) =>
            entry.code === 'no3'
              ? { ...entry, recommended: { fresh: { targetMax: 10, alertMax: 20 } } }
              : entry
          )
        )
    )

    try {
      const response = await client
        .put(`/vivariums/${vivarium.id}`)
        .withInertia()
        .header('referer', `/vivariums/${vivarium.id}/edit`)
        .form({
          name: vivarium.name,
          description: '',
          lengthCm: '',
          widthCm: '',
          heightCm: '',
          volumeLiters: '',
          startedOn: vivarium.startedOn.toISODate()!,
          waterType: 'salt',
        })
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)
      response.assertHeader('location', `/vivariums/${vivarium.id}/edit`)
    } finally {
      app.container.restore(MeasureTypeCatalog)
    }

    await vivarium.refresh()
    assert.equal(vivarium.waterType, 'salt')
    assert.deepEqual(await rangeOf(vivarium, 'no3'), saved)
    assert.deepEqual(saved, { ...NO_TARGET_RANGE, targetMax: 25, alertMax: 50 })
  })

  test('TGT-11 the tracked measures page sends the ranges recommended for the water type of the vivarium', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3', 'temperature'])
    await setRange(vivarium, 'temperature', { targetMin: 25 })

    const response = await client.get(rangesPage(vivarium)).withInertia().loginAs(user)

    const props = response.inertiaProps as {
      trackedMeasures: {
        measureType: { code: string }
        targetRange: TargetRange
        recommendedTargetRange: TargetRange
      }[]
    }
    assert.deepEqual(
      props.trackedMeasures.map(({ measureType, targetRange, recommendedTargetRange }) => [
        measureType.code,
        targetRange,
        recommendedTargetRange,
      ]),
      [
        [
          'no3',
          { ...NO_TARGET_RANGE, targetMax: 25, alertMax: 50 },
          { ...NO_TARGET_RANGE, targetMax: 25, alertMax: 50 },
        ],
        ['temperature', { ...NO_TARGET_RANGE, targetMin: 25 }, NO_TARGET_RANGE],
      ]
    )

    /**
     * Their summary, as rendered by the server (SSR).
     */
    const text = textOf(renderedPage(await client.get(rangesPage(vivarium)).loginAs(user)))
    assert.include(text, 'target ≤ 25 · alert ≤ 50 mg/L')
    assert.include(text, 'target ≥ 25 °C')
  })

  test('saving the range of a tracked measure removed meanwhile is refused', async ({ assert }) => {
    const { vivarium } = await vivariumTracking(['no3'])
    const stale = await trackedMeasureOf(vivarium, 'no3')
    const removed = await trackedMeasureOf(vivarium, 'no3')
    await removed.delete()

    const service = await app.container.make(TrackedMeasureService)
    await assert.rejects(
      () =>
        service.setRangesAndSchedule(vivarium, stale, {
          ...stale.schedule,
          ...NO_TARGET_RANGE,
          targetMax: 25,
        }),
      /E_ROW_NOT_FOUND|Row not found/
    )
  })

  test('SCH-1 saving from a copy read before a concurrent change replaces the six values', async ({
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['no3'])
    const service = await app.container.make(TrackedMeasureService)
    const first = await trackedMeasureOf(vivarium, 'no3')
    const second = await trackedMeasureOf(vivarium, 'no3')

    await service.setRangesAndSchedule(vivarium, first, {
      ...NO_TARGET_RANGE,
      measureEveryDays: 20,
      staleAfterDays: 30,
    })
    /**
     * Against its old copy (7 and 14), only the staleness differs: saving
     * that copy would leave a rhythm of 20 above a staleness of 10.
     */
    await service.setRangesAndSchedule(vivarium, second, {
      ...NO_TARGET_RANGE,
      targetMax: 25,
      measureEveryDays: 7,
      staleAfterDays: 10,
    })

    const saved = await trackedMeasureOf(vivarium, 'no3')
    assert.deepEqual(saved.schedule, { measureEveryDays: 7, staleAfterDays: 10 })
    assert.equal(saved.targetRange.targetMax, 25)
    assert.deepEqual(second.schedule, saved.schedule)
  })

  test('SCH-28 a change of some values is resolved against the row saved, not against a copy read before', async ({
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['no3'])
    const service = await app.container.make(TrackedMeasureService)
    const first = await trackedMeasureOf(vivarium, 'no3')
    const second = await trackedMeasureOf(vivarium, 'no3')

    await service.setRangesAndSchedule(vivarium, first, {
      ...NO_TARGET_RANGE,
      measureEveryDays: 20,
      staleAfterDays: 30,
    })
    /**
     * As the tool of the assistants does: only the staleness is sent,
     * the rest comes from the row.
     */
    const seen: unknown[] = []
    await service.setRangesAndSchedule(vivarium, second, async (saved) => {
      seen.push(saved.schedule)
      return { ...saved.targetRange, ...saved.schedule, staleAfterDays: 40 }
    })

    assert.deepEqual(seen, [{ measureEveryDays: 20, staleAfterDays: 30 }])
    const saved = await trackedMeasureOf(vivarium, 'no3')
    assert.deepEqual(saved.schedule, { measureEveryDays: 20, staleAfterDays: 40 })
  })

  test('TGT-12 removing a tracked measure loses its ranges', async ({ client, assert }) => {
    const { user, vivarium } = await vivariumTracking(['no3', 'temperature'])
    await setRange(vivarium, 'no3', { targetMax: 10, alertMax: 20 })
    const no3 = await trackedMeasureOf(vivarium, 'no3')

    await client
      .delete(`${rangesPage(vivarium)}/${no3.id}`)
      .withInertia()
      .header('referer', rangesPage(vivarium))
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)
    const service = await app.container.make(TrackedMeasureService)
    await service.add(vivarium, 'no3')

    assert.deepEqual(await rangeOf(vivarium, 'no3'), {
      ...NO_TARGET_RANGE,
      targetMax: 25,
      alertMax: 50,
    })
  })

  test('TGT-13 each tile of the dashboard has the status of its tracked measure, with a constant number of queries', async ({
    client,
    assert,
  }) => {
    const codes = MEASURE_TYPES.filter((entry) => !entry.retired).map(({ code }) => code)
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    await setRange(vivarium, 'temperature', { targetMin: 25, targetMax: 26, alertMax: 28 })
    await storeMeasures(vivarium, daysAgo(1), { temperature: 29, ph: 7 })

    const response = await client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)
    assert.deepEqual(
      (response.inertiaProps.tiles as { status: string | null }[]).map(({ status }) => status),
      ['alert', null]
    )

    /**
     * As rendered by the server (SSR): a label, not only a colour.
     */
    const page = renderedPage(await client.get(`/vivariums/${vivarium.id}`).loginAs(user))
    assert.include(page, 'data-status="alert"')
    assert.include(textOf(page), 'Out of limits')

    const dashboard = () => client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)
    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(dashboard)
    const withTwo = await countQueries(dashboard)
    const service = await app.container.make(TrackedMeasureService)
    for (const code of codes.filter((other) => other !== 'temperature' && other !== 'ph')) {
      await service.add(vivarium, code)
    }
    assert.equal(await countQueries(dashboard), withTwo)
  })

  test('TGT-14 the chart of a tracked type has its ranges and an axis that covers the target range; an untracked one has none', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    await setRange(vivarium, 'temperature', {
      alertMin: 20,
      targetMin: 24,
      targetMax: 26,
      alertMax: 30,
    })
    await storeMeasures(vivarium, daysAgo(2), { temperature: 25.2, ph: 7 })
    await storeMeasures(vivarium, daysAgo(1), { temperature: 25.3, ph: 7.1 })
    const trackedPh = await trackedMeasureOf(vivarium, 'ph')
    await trackedPh.delete()

    const chart = async (code: string) => {
      const response = await client
        .get(`/vivariums/${vivarium.id}/charts/${code}`)
        .withInertia()
        .loginAs(user)
      return response.inertiaProps.series as {
        targetRange: TargetRange | null
        valueAxis: [number, number]
      }
    }

    const temperature = await chart('temperature')
    assert.deepEqual(temperature.targetRange, {
      alertMin: 20,
      targetMin: 24,
      targetMax: 26,
      alertMax: 30,
    })
    assert.deepEqual(temperature.valueAxis, [24, 26])
    const ph = await chart('ph')
    assert.isNull(ph.targetRange)
  })

  test('TGT-20 the chart page shows the status of the last value beside the title, none without ranges', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph', 'kh'])
    await setRange(vivarium, 'temperature', { targetMin: 24, targetMax: 26, alertMax: 28 })
    await setRange(vivarium, 'kh', { targetMin: 4, targetMax: 8 })
    await storeMeasures(vivarium, daysAgo(12), { temperature: 25, ph: 7, kh: 6 })
    await storeMeasures(vivarium, daysAgo(10), { temperature: 29, ph: 7.1, kh: 7 })
    const trackedKh = await trackedMeasureOf(vivarium, 'kh')
    await trackedKh.delete()

    const page = async (code: string, qs = '') =>
      renderedPage(await client.get(`/vivariums/${vivarium.id}/charts/${code}${qs}`).loginAs(user))

    const temperature = await page('temperature')
    assert.include(temperature, 'data-status="alert"')
    assert.include(textOf(temperature), 'Out of limits')
    /**
     * The last value, 10 days ago, is out of a 7-day range.
     */
    assert.include(await page('temperature', '?range=7d'), 'data-status="alert"')
    /**
     * Without bounds, and no longer tracked (whatever it had).
     */
    assert.notInclude(await page('ph'), 'data-status=')
    assert.notInclude(await page('kh'), 'data-status=')
  })

  test('TGT-15 the home page counts the tracked measures out of limits and to watch, with a constant number of queries', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivariumWith = async (name: string, values: Record<string, number>) => {
      const { vivarium } = await vivariumTracking(['temperature', 'no2', 'no3', 'ph'], user)
      await vivarium.merge({ name }).save()
      await setRange(vivarium, 'temperature', { targetMin: 25, targetMax: 26, alertMax: 28 })
      await storeMeasures(vivarium, daysAgo(1), values)
      return vivarium
    }
    await vivariumWith('A', { temperature: 29, no2: 0.2, no3: 30, ph: 7 })
    await vivariumWith('B', { temperature: 25, no2: 0, no3: 10, ph: 9 })
    const home = () => client.get('/').withInertia().loginAs(user)

    const response = await home()
    assert.deepEqual(
      (
        response.inertiaProps.vivariums as {
          name: string
          statusCounts: { alert: number; watch: number }
        }[]
      ).map(({ name, statusCounts }) => [name, statusCounts]),
      [
        ['A', { alert: 2, watch: 1 }],
        ['B', { alert: 0, watch: 0 }],
      ]
    )

    /**
     * As rendered by the server (SSR).
     */
    const text = textOf(renderedPage(await client.get('/').loginAs(user)))
    assert.include(text, '2 parameters out of limits')
    assert.include(text, '1 parameter to watch')

    await home()
    const withTwo = await countQueries(home)
    for (const name of ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']) {
      await vivariumWith(name, { temperature: 30, no2: 1, no3: 60, ph: 7 })
    }
    assert.equal(await countQueries(home), withTwo)
  })

  test('TGT-19 the history gives each value its status against the current range, with a constant number of queries', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'no2', 'ph', 'kh'])
    await setRange(vivarium, 'temperature', { targetMin: 25, targetMax: 26, alertMax: 28 })
    await setRange(vivarium, 'no2', { targetMax: 0, alertMax: 0.1 })
    const kh = await setRange(vivarium, 'kh', { targetMin: 4, targetMax: 8 })
    await storeMeasures(vivarium, daysAgo(2), { temperature: 29, no2: 0.05, ph: 7, kh: 2 })
    await storeMeasures(vivarium, daysAgo(1), { temperature: 25.5 })
    /**
     * A type no longer tracked has no range, whatever it had.
     */
    const service = await app.container.make(TrackedMeasureService)
    await service.remove(vivarium, kh)

    const history = () =>
      client.get(`/vivariums/${vivarium.id}/measures`).withInertia().loginAs(user)
    const statuses = async () => {
      const response = await history()
      const { readings } = response.inertiaProps as {
        readings: {
          data: { measures: { measureType: { code: string }; status: string | null }[] }[]
        }
      }
      return readings.data.map(({ measures }) =>
        Object.fromEntries(measures.map(({ measureType, status }) => [measureType.code, status]))
      )
    }

    assert.deepEqual(await statuses(), [
      { temperature: 'on_target' },
      { temperature: 'alert', no2: 'watch', ph: null, kh: null },
    ])

    /**
     * As rendered by the server (SSR): a label, not only a colour.
     */
    const page = renderedPage(await client.get(`/vivariums/${vivarium.id}/measures`).loginAs(user))
    assert.include(page, 'data-status="alert"')
    assert.include(textOf(page), 'Out of limits')

    /**
     * The current range applies to past values.
     */
    await setRange(vivarium, 'temperature', { targetMin: 25, targetMax: 26, alertMax: 30 })
    const [, older] = await statuses()
    assert.equal(older.temperature, 'watch')

    await history()
    const withTwo = await countQueries(history)
    for (const days of [3, 4, 5, 6, 7, 8]) {
      await storeMeasures(vivarium, daysAgo(days), { temperature: 27, no2: 0.2, ph: 7 })
    }
    assert.equal(await countQueries(history), withTwo)
  })

  test('TGT-16 get_vivarium and get_series give the ranges and the status', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    await setRange(vivarium, 'temperature', { targetMin: 25, targetMax: 26 })
    await storeMeasures(vivarium, daysAgo(1), { temperature: 27 })
    const { token } = await connectApp(user, ['read'])

    const { data: tank } = await callTool(client, token, 'get_vivarium', {
      vivariumId: vivarium.id,
    })
    const { data: series } = await callTool(client, token, 'get_series', {
      vivariumId: vivarium.id,
      type: 'temperature',
      range: '30d',
    })

    const [temperature] = tank.trackedMeasures
    assert.deepInclude(temperature, {
      code: 'temperature',
      alertMin: null,
      targetMin: 25,
      targetMax: 26,
      alertMax: null,
      status: 'watch',
    })
    assert.deepEqual(series.targetRange, {
      alertMin: null,
      targetMin: 25,
      targetMax: 26,
      alertMax: null,
    })
  })

  test('TGT-17 set_target_range changes the bounds sent, removes the null ones and refuses invalid ones', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumTracking(['no3', 'temperature'], user)
    const { token } = await connectApp(user)

    const changed = await callTool(client, token, 'set_target_range', {
      vivariumId: vivarium.id,
      type: 'no3',
      alertMax: 40,
    })
    assert.deepEqual(changed.data, {
      code: 'no3',
      label: 'Nitrates (NO₃)',
      unit: 'mg/L',
      alertMin: null,
      targetMin: null,
      targetMax: 25,
      alertMax: 40,
      status: null,
      measureEveryDays: 7,
      staleAfterDays: 14,
      dueAt: null,
      dueStatus: 'due',
    })

    await callTool(client, token, 'set_target_range', {
      vivariumId: vivarium.id,
      type: 'no3',
      targetMax: null,
    })
    assert.deepEqual(await rangeOf(vivarium, 'no3'), { ...NO_TARGET_RANGE, alertMax: 40 })

    for (const [args, message] of [
      [{ type: 'no3', targetMin: 50 }, 'alertMax: '],
      [{ type: 'no3', targetMin: 600 }, 'targetMin: Saisissez un nombre entre 0 et 500'],
      [{ type: 'ph', targetMin: 7 }, "Ce paramètre n'est pas suivi sur ce bac."],
      [{ type: 'no3' }, 'Indiquez au moins une borne ou une durée à modifier.'],
    ] as const) {
      const refused = await callTool(client, token, 'set_target_range', {
        vivariumId: vivarium.id,
        ...args,
      })
      assert.isTrue(refused.isError, JSON.stringify(args))
      assert.include(refused.text, message)
    }
    assert.deepEqual(await rangeOf(vivarium, 'no3'), { ...NO_TARGET_RANGE, alertMax: 40 })

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    const archived = await callTool(client, token, 'set_target_range', {
      vivariumId: vivarium.id,
      type: 'no3',
      alertMax: 30,
    })
    assert.isTrue(archived.isError)
    assert.deepEqual(await rangeOf(vivarium, 'no3'), { ...NO_TARGET_RANGE, alertMax: 40 })
  })

  test('TGT-18 set_target_range needs the write right and finds only the vivariums of the user', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3'])
    const readOnly = await connectApp(user, ['read'])
    const other = await connectApp(await UserFactory.create())

    assert.notInclude(await listTools(client, readOnly.token), 'set_target_range')
    const refused = await callTool(client, readOnly.token, 'set_target_range', {
      vivariumId: vivarium.id,
      type: 'no3',
      alertMax: 40,
    })
    assert.deepEqual(refused.response.body().error, {
      code: -32602,
      message: 'Tool set_target_range not found',
    })
    const notFound = await callTool(client, other.token, 'set_target_range', {
      vivariumId: vivarium.id,
      type: 'no3',
      alertMax: 40,
    })
    assert.equal(notFound.text, 'Tank not found.')
    assert.deepEqual(await rangeOf(vivarium, 'no3'), {
      ...NO_TARGET_RANGE,
      targetMax: 25,
      alertMax: 50,
    })
  })
})

/**
 * Changes of ranges that overlap an archiving, on several connections
 * (docs/architecture.md): the database is emptied by truncation.
 */
test.group('Target ranges on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  group.teardown(() => testUtils.db().seed())

  test('TGT-4 saving ranges while the vivarium is archived is refused once the archiving is done', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const temperature = await trackedMeasureOf(vivarium, 'temperature')

    const response = await sendDuringArchiving(vivarium, () =>
      saveRange(client, user, vivarium, temperature.id, { targetMin: '25' })
    )

    response.assertHeader('location', rangesPage(vivarium))
    response.assertFlashMessage('notification', {
      type: 'error',
      message: 'This tank is archived: unarchive it to change it.',
    })
    assert.deepEqual(await rangeOf(vivarium, 'temperature'), NO_TARGET_RANGE)
  })
})
