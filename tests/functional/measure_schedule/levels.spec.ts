import { test } from '@japa/runner'
import VivariumMember from '#models/vivarium_member'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { deleteReading, putReading, storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  asUser,
  createDevice,
  freezeNow,
  sendMeasures,
  storeDeviceMeasures,
  unfreezeNow,
} from '#tests/helpers/devices'
import {
  before,
  dueStatusesOf,
  homeProps,
  setSchedule,
  todoOf,
  type TileProps,
} from '#tests/helpers/schedule'

/**
 * The level of a tracked measure against its schedule, at the instant of
 * the request (docs/features/14-measure-schedule.md). The clock of the
 * application is frozen: an age is exact, to the minute.
 */

const NOW = '2026-06-15T12:00:00Z'

test.group('Measure schedule: levels', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('SCH-11 with 7 and 14 days, a last value is to measure from 7 days exactly and stale from 14 days exactly', async ({
    client,
    assert,
  }) => {
    const ages = {
      temperature: { days: 7, minutes: -1 },
      ph: { days: 7 },
      kh: { days: 14, minutes: -1 },
      gh: { days: 14 },
    }
    const { user, vivarium } = await vivariumTracking(Object.keys(ages))
    for (const [code, age] of Object.entries(ages)) {
      await setSchedule(vivarium, code, { measureEveryDays: 7, staleAfterDays: 14 })
      await storeMeasures(vivarium, before(NOW, age), { [code]: 7 })
    }

    assert.deepEqual(await dueStatusesOf(client, user, vivarium), {
      temperature: null,
      ph: 'due',
      kh: 'due',
      gh: 'stale',
    })
  })

  test('SCH-12 a schedule alone is never stale, a staleness alone never to measure, equal durations go straight to stale, none gives no level', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph', 'kh', 'gh', 'no3'])
    await setSchedule(vivarium, 'temperature', { measureEveryDays: 7 })
    await storeMeasures(vivarium, before(NOW, { days: 365 }), { temperature: 25, no3: 10 })
    await setSchedule(vivarium, 'ph', { staleAfterDays: 14 })
    await storeMeasures(vivarium, before(NOW, { days: 10 }), { ph: 7 })
    await setSchedule(vivarium, 'kh', { staleAfterDays: 14 })
    await storeMeasures(vivarium, before(NOW, { days: 14 }), { kh: 6 })
    await setSchedule(vivarium, 'gh', { measureEveryDays: 7, staleAfterDays: 7 })
    await storeMeasures(vivarium, before(NOW, { days: 7 }), { gh: 8 })
    await setSchedule(vivarium, 'no3', {})

    assert.deepEqual(await dueStatusesOf(client, user, vivarium), {
      temperature: 'due',
      ph: null,
      kh: 'stale',
      gh: 'stale',
      no3: null,
    })

    /**
     * Just before 7 days, equal durations give no level: never "due".
     */
    freezeNow(before(NOW, { minutes: 1 }))
    const earlier = await dueStatusesOf(client, user, vivarium)
    assert.isNull(earlier.gh)
  })

  test('SCH-13 a tracked measure never measured is to measure with a schedule, with or without a staleness, and has no level with a staleness alone', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph', 'kh', 'gh'])
    await setSchedule(vivarium, 'temperature', { measureEveryDays: 7 })
    await setSchedule(vivarium, 'ph', { measureEveryDays: 7, staleAfterDays: 14 })
    await setSchedule(vivarium, 'kh', { staleAfterDays: 14 })
    await setSchedule(vivarium, 'gh', {})

    assert.deepEqual(await dueStatusesOf(client, user, vivarium), {
      temperature: 'due',
      ph: 'due',
      kh: null,
      gh: null,
    })
    assert.deepEqual(await todoOf(client, user), [`${vivarium.name} stale= due=temperature,ph`])
  })

  test('SCH-14 a day lasts 24 hours whatever the time zone: across the change to summer time, due at 19:00 local time, for the owner and a member alike', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const member = await UserFactory.merge({ timezone: 'America/Toronto' }).create()
    const { vivarium } = await vivariumTracking(['temperature'], owner)
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    await setSchedule(vivarium, 'temperature', { measureEveryDays: 1 })
    /**
     * 18:00 in Paris on 27 March 2027, the day before the change to
     * summer time.
     */
    await storeMeasures(vivarium, '2027-03-27T17:00:00Z', { temperature: 25 })

    /**
     * 18:59 in Paris on 28 March: 23 hours and 59 minutes later.
     */
    freezeNow('2027-03-28T16:59:00Z')
    assert.deepEqual(await dueStatusesOf(client, owner, vivarium), { temperature: null })
    assert.deepEqual(await dueStatusesOf(client, member, vivarium), { temperature: null })
    assert.deepEqual(await todoOf(client, owner), [])

    /**
     * 19:00 in Paris: 24 hours later.
     */
    freezeNow('2027-03-28T17:00:00Z')
    assert.deepEqual(await dueStatusesOf(client, owner, vivarium), { temperature: 'due' })
    assert.deepEqual(await dueStatusesOf(client, member, vivarium), { temperature: 'due' })
    assert.deepEqual(await todoOf(client, owner), [`${vivarium.name} stale= due=temperature`])
    assert.deepEqual(await todoOf(client, member), [`${vivarium.name} stale= due=temperature`])
  })

  test('SCH-15 a measure sent by a sensor postpones the due date as a reading does', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    await setSchedule(vivarium, 'temperature', { measureEveryDays: 1 })
    await storeMeasures(vivarium, before(NOW, { days: 3 }), { temperature: 25 })
    const { token } = await createDevice(vivarium)

    assert.deepEqual(await dueStatusesOf(client, user, vivarium), { temperature: 'due' })
    assert.deepEqual(await todoOf(client, user), [`${vivarium.name} stale= due=temperature`])

    const sent = await sendMeasures(client, token, {
      measures: [{ type: 'temperature', value: 25.5 }],
    })
    sent.assertStatus(200)

    assert.deepEqual(await dueStatusesOf(client, user, vivarium), { temperature: null })
    assert.deepEqual(await todoOf(client, user), [])
  })

  test('SCH-16 deleting or moving back the last reading, or deleting the last measures of a sensor, brings the due date back to the previous measure', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3', 'ph', 'temperature'])
    const { device } = await createDevice(vivarium, 'Probe')
    for (const code of ['no3', 'ph', 'temperature']) {
      await setSchedule(vivarium, code, { measureEveryDays: 7, staleAfterDays: 30 })
    }
    await storeMeasures(vivarium, before(NOW, { days: 10 }), { no3: 10, ph: 7, temperature: 25 })
    /**
     * The last values: a reading of each of two types, at different
     * instants, and a measure of the sensor.
     */
    await storeMeasures(vivarium, '2026-06-14T10:00:00Z', { no3: 12 })
    await storeMeasures(vivarium, '2026-06-14T11:00:00Z', { ph: 7.2 })
    await storeDeviceMeasures(device, '2026-06-14T12:00:00Z', { temperature: 26 })
    const line = async () => {
      const [first] = await todoOf(client, user)
      return first
    }

    assert.deepEqual(await dueStatusesOf(client, user, vivarium), {
      no3: null,
      ph: null,
      temperature: null,
    })
    assert.isUndefined(await line())

    const deleted = await deleteReading(client, user, vivarium, '2026-06-14T10:00:00Z')
    deleted.assertFlashMessage('notification', {
      type: 'success',
      message: 'Reading deleted (1 measure).',
    })
    assert.deepInclude(await dueStatusesOf(client, user, vivarium), { no3: 'due', ph: null })
    assert.equal(await line(), `${vivarium.name} stale= due=no3`)

    /**
     * Moved 8 days back, the day after the previous measure.
     */
    const moved = await putReading(client, user, vivarium, '2026-06-14T11:00:00Z', {
      measuredAt: '2026-06-06T11:00',
      values: { ph: '7,2' },
    })
    moved.assertFlashMessage('notification', { type: 'success', message: 'Reading updated.' })
    assert.deepInclude(await dueStatusesOf(client, user, vivarium), {
      ph: 'due',
      temperature: null,
    })
    assert.equal(await line(), `${vivarium.name} stale= due=no3,ph`)

    const period = await asUser(
      client.delete(`/vivariums/${vivarium.id}/devices/${device.id}/measures`).json({
        from: '2026-06-14T00:00',
        to: '2026-06-14T23:59',
        type: 'temperature',
      }),
      user,
      vivarium
    )
    period.assertFlashMessage('notification', {
      type: 'success',
      message: '1 measure of Probe deleted.',
    })
    assert.deepEqual(await dueStatusesOf(client, user, vivarium), {
      no3: 'due',
      ph: 'due',
      temperature: 'due',
    })
    assert.equal(await line(), `${vivarium.name} stale= due=no3,ph,temperature`)
  })

  test('SCH-17 a stale value out of limits keeps its status; a tracked measure with bounds and no measure counts in no status', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['no3', 'no2'])
    await storeMeasures(vivarium, before(NOW, { days: 20 }), { no3: 80 })

    const response = await client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)
    const [no3, no2] = response.inertiaProps.tiles as TileProps[]
    assert.deepInclude(no3, { status: 'alert', dueStatus: 'stale' })
    /**
     * Recommended bounds, never measured: to measure, without status.
     */
    assert.deepInclude(no2, { status: null, dueStatus: 'due', last: null })

    const { vivariums, todo } = await homeProps(client, user)
    assert.deepEqual(vivariums[0].statusCounts, { alert: 1, watch: 0 })
    assert.deepEqual(vivariums[0].dueCounts, { stale: 1, due: 1 })
    assert.deepEqual(todo[0].staleTypes, ['no3'])
    assert.deepEqual(todo[0].dueTypes, ['no2'])
  })
})
