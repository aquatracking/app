import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'
import type Device from '#models/device'
import type Vivarium from '#models/vivarium'
import testUtils from '@adonisjs/core/services/test_utils'
import { setRange } from '#tests/helpers/schedule'
import { expectStatus } from '#tests/helpers/assistants'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  activityDetail,
  activityPage,
  activityProps,
  activityUrl,
  itemsOf,
  memberOf,
  renderedDeviceDays,
  renderedMarks,
} from '#tests/helpers/activity'
import {
  asUser,
  createDevice,
  freezeNow,
  sourcedMeasuresOf,
  storeDeviceMeasures,
  unfreezeNow,
} from '#tests/helpers/devices'

interface Detail {
  date: string
  count: number
  measures: { id: string; measuredAt: string; value: number; status: string | null }[] | null
  hours:
    | {
        startsAt: string
        offset: string | null
        count: number
        min: number
        max: number
        status: string | null
        bound: string | null
      }[]
    | null
  chartRange: string
  period: { from: string; to: string }
}

function detailOf(device: Device, date: string, type = 'temperature') {
  return { detailDevice: device.id, detailDate: date, detailType: type }
}

/**
 * One measure of the temperature a minute from an instant, their value
 * being their rank.
 */
async function storeMinutes(device: Device, from: string, count: number) {
  const start = DateTime.fromISO(from, { zone: 'utc' })
  for (let minutes = 0; minutes < count; minutes++) {
    await storeDeviceMeasures(device, start.plus({ minutes }).toISO()!, { temperature: minutes })
  }
}

async function deviceItems(client: ApiClient, user: User, vivarium: Vivarium) {
  const { days } = await activityProps(client, user, vivarium, { tab: 'devices' })
  return itemsOf(days, 'device')
}

/**
 * The days of the sensors on the activity page
 * (docs/features/20-activity.md).
 */
test.group('Activity: sensors', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.teardown(() => unfreezeNow())

  test('ACT-17 a day has one line per sensor and parameter, by name then in catalog order, with the exact minimum, maximum, average and count', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device: second } = await createDevice(vivarium, 'Probe b')
    const { device: first } = await createDevice(vivarium, 'probe A')
    await storeDeviceMeasures(first, '2026-01-15T08:00:00Z', { temperature: 19.4, ph: 7 })
    await storeDeviceMeasures(first, '2026-01-15T09:00:00Z', { temperature: 25.1, ph: 7.5 })
    await storeDeviceMeasures(first, '2026-01-15T10:00:00Z', { temperature: 25 })
    await storeDeviceMeasures(first, '2026-01-16T00:00:00Z', { temperature: 30 })
    await storeDeviceMeasures(second, '2026-01-15T08:30:00Z', { temperature: 21 })
    await storeMeasures(vivarium, '2026-01-15T12:00:00Z', { temperature: 40 })

    const { days } = await activityProps(client, user, vivarium, {
      tab: 'devices',
      date: '2026-01-15',
    })
    assert.lengthOf(days, 1)
    const lines = itemsOf(days, 'device').map(
      ({ device, measureType, count, min, max, average }) =>
        `${device.name} ${measureType.code} ${count}: ${min}-${max} ~${average}`
    )
    assert.sameMembers(lines, [
      'probe A temperature 3: 19.4-25.1 ~23.2',
      'probe A ph 2: 7-7.5 ~7.25',
      'Probe b temperature 1: 21-21 ~21',
    ])
    assert.equal(lines[2], 'Probe b temperature 1: 21-21 ~21')
  })

  test('ACT-18 a line has the worst status of its minimum and maximum, with the bound that has it', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    await setRange(vivarium, 'temperature', {
      alertMin: 20,
      targetMin: 22,
      targetMax: 26,
      alertMax: 28,
    })
    const { device } = await createDevice(vivarium, 'Probe')
    const cases = [
      ['2026-01-10', [19, 27], 'alert', 'min'],
      ['2026-01-11', [21, 29], 'alert', 'max'],
      ['2026-01-12', [23, 27], 'watch', 'max'],
      ['2026-01-13', [21, 25], 'watch', 'min'],
      ['2026-01-14', [19, 29], 'alert', 'both'],
      ['2026-01-15', [23, 25], 'on_target', null],
      ['2026-01-16', [19], 'alert', null],
      ['2026-01-17', [19, 19], 'alert', null],
    ] as const
    for (const [day, values] of cases) {
      for (const [hour, value] of values.entries()) {
        await storeDeviceMeasures(device, `${day}T1${hour}:00:00Z`, { temperature: value })
      }
    }

    const items = await deviceItems(client, user, vivarium)
    items.reverse()
    assert.deepEqual(
      items.map(({ status, bound }) => [status, bound]),
      cases.map(([, , status, bound]) => [status, bound])
    )

    /**
     * As rendered by the server (SSR), in the language of the user.
     */
    const french = await memberOf(vivarium, { locale: 'fr' })
    const page = await activityPage(client, french, vivarium, { tab: 'devices' })
    assert.lengthOf(renderedDeviceDays(page), cases.length)
    assert.deepEqual(renderedMarks(page).reverse(), [
      'alert: Min hors limites',
      'alert: Max hors limites',
      'watch: Max à surveiller',
      'watch: Min à surveiller',
      'alert: Min et max hors limites',
      'alert: Hors limites',
      'alert: Hors limites',
    ])

    await setRange(vivarium, 'temperature', {})
    const [last] = await deviceItems(client, user, vivarium)
    assert.deepEqual([last.status, last.bound], [null, null])
  })

  test('ACT-19 a day unfolds, on demand only, into its 60 measures, or from 61 into its local hours, then into the measures of an hour', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature', 'ph'])
    const member = await memberOf(vivarium, { timezone: 'Asia/Kolkata' })
    await setRange(vivarium, 'temperature', { targetMax: 29, alertMax: 50 })
    const { device } = await createDevice(vivarium, 'Probe')
    /**
     * From 13:30 to 14:29 in Kolkata (UTC+5:30).
     */
    await storeMinutes(device, '2026-01-15T08:00:00Z', 60)
    await storeDeviceMeasures(device, '2026-01-15T08:00:00Z', { ph: 7 })
    const qs = { tab: 'devices', ...detailOf(device, '2026-01-15') }

    const first = await client.get(activityUrl(vivarium)).qs(qs).withInertia().loginAs(member)
    for (const prop of ['deviceDay', 'deviceHour', 'periodCount']) {
      assert.notProperty(first.inertiaProps, prop)
    }

    const short = await activityDetail<Detail>(client, member, vivarium, 'deviceDay', qs)
    assert.equal(short.count, 60)
    assert.isNull(short.hours)
    assert.lengthOf(short.measures!, 60)
    assert.deepInclude(short.measures![0], { value: 59, status: 'alert' })
    assert.isTrue(short.measures![0].measuredAt.startsWith('2026-01-15T08:59:00'))
    assert.deepEqual(short.period, { from: '2026-01-15T00:00', to: '2026-01-15T23:59' })

    await storeDeviceMeasures(device, '2026-01-15T09:00:00Z', { temperature: 60 })
    const long = await activityDetail<Detail>(client, member, vivarium, 'deviceDay', qs)
    assert.equal(long.count, 61)
    assert.isNull(long.measures)
    assert.deepEqual(
      long.hours!.map(({ startsAt, offset, count, min, max, status, bound }) => [
        DateTime.fromISO(startsAt).toMillis(),
        offset,
        count,
        min,
        max,
        status,
        bound,
      ]),
      [
        [Date.parse('2026-01-15T08:30:00Z'), null, 31, 30, 60, 'alert', 'max'],
        [Date.parse('2026-01-15T07:30:00Z'), null, 30, 0, 29, 'on_target', null],
      ]
    )

    const hour = (detailHour: string) =>
      activityDetail<Detail['measures']>(client, member, vivarium, 'deviceHour', {
        ...qs,
        detailHour,
      })
    const values = (await hour(long.hours![1].startsAt))!.map(({ value }) => value)
    assert.deepEqual(
      values,
      Array.from({ length: 30 }, (_, index) => 29 - index)
    )
    assert.isNull(await hour('2026-01-16T07:30:00Z'))
    assert.isNull(await hour('now'))
  })

  test('ACT-19 the hour repeated by the change to winter time is two lines with their offsets, each with its measures', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const member = await memberOf(vivarium, { timezone: 'Europe/Paris' })
    const { device } = await createDevice(vivarium, 'Probe')
    /**
     * 02:00 to 02:59 twice on 2025-10-26 in Paris, from 00:00Z.
     */
    await storeMinutes(device, '2025-10-26T00:00:00Z', 121)
    const qs = { tab: 'devices', ...detailOf(device, '2025-10-26') }

    const { hours } = await activityDetail<Detail>(client, member, vivarium, 'deviceDay', qs)
    assert.deepEqual(
      hours!.map(({ startsAt, offset, count, min }) => [
        DateTime.fromISO(startsAt).toUTC().toFormat('HH:mm'),
        offset,
        count,
        min,
      ]),
      [
        ['02:00', null, 1, 120],
        ['01:00', 'UTC+1', 60, 60],
        ['00:00', 'UTC+2', 60, 0],
      ]
    )
    for (const [{ startsAt }, last] of [
      [hours![1], 119],
      [hours![2], 59],
    ] as const) {
      const measures = await activityDetail<Detail['measures']>(
        client,
        member,
        vivarium,
        'deviceHour',
        { ...qs, detailHour: startsAt }
      )
      assert.lengthOf(measures!, 60)
      assert.equal(measures![0].value, last)
    }
  })

  test('ACT-19 a day leads to the shortest range of the chart that contains it, and one that is not of the vivarium has no detail', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium, 'Probe')
    const other = await vivariumTracking(['temperature'], user)
    const { device: foreign } = await createDevice(other.vivarium, 'Foreign')
    await storeDeviceMeasures(foreign, '2026-01-15T08:00:00Z', { temperature: 25 })
    const days = [
      '2026-06-15',
      '2026-06-14',
      '2026-06-01',
      '2026-04-01',
      '2026-01-15',
      '2025-07-01',
      '2025-01-02',
    ]
    for (const day of days) {
      await storeDeviceMeasures(device, `${day}T08:00:00Z`, { temperature: 25 })
    }
    freezeNow('2026-06-15T20:00:00Z')
    const detail = (of: Device, date: string, type?: string) =>
      activityDetail<Detail | null>(client, user, vivarium, 'deviceDay', detailOf(of, date, type))

    const ranges = []
    for (const day of days) {
      ranges.push((await detail(device, day))!.chartRange)
    }
    assert.deepEqual(ranges, ['24h', '7d', '30d', '3m', '6m', '1y', 'all'])

    assert.isNull(await detail(foreign, '2026-01-15'))
    assert.isNull(await detail(device, '2026-06-15', 'ph'))
    for (const date of ['2026-06-13', 'yesterday', '9999-12-31', '0001-01-01']) {
      assert.isNull(await detail(device, date), date)
    }
  })

  test('ACT-20 a member deletes one measure of a sensor and goes back with the same filters; the others of the minute stay, and a reading or another vivarium is not found', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature', 'ph', 'kh', 'gh'])
    const member = await memberOf(vivarium)
    const { device: first } = await createDevice(vivarium, 'Probe')
    const { device: second } = await createDevice(vivarium, 'Other')
    const at = '2026-01-15T18:00:00Z'
    await storeDeviceMeasures(first, at, { temperature: 25, ph: 7 })
    const [foreign] = await storeDeviceMeasures(second, at, { kh: 6 })
    const [manual] = await storeMeasures(vivarium, at, { gh: 8 })
    const other = await vivariumTracking(['kh'], member)
    const qs = { tab: 'devices', type: 'temperature', device: first.id, date: '2026-01-15' }
    const { activity } = await activityProps(client, member, vivarium, qs)
    const { measures } = await activityDetail<Detail>(client, member, vivarium, 'deviceDay', {
      ...qs,
      ...detailOf(first, '2026-01-15'),
    })
    const remove = (id: string, on = vivarium) =>
      asUser(
        client.delete(`/vivariums/${on.id}/device-measures/${id}`).qs({ activity }),
        member,
        on,
        activityUrl(on)
      )

    const deleted = await remove(measures![0].id)
    deleted.assertHeader(
      'location',
      `${activityUrl(vivarium)}?tab=devices&type=temperature&device=${first.id}&date=2026-01-15`
    )
    deleted.assertFlashMessage('notification', { type: 'success', message: 'Measure deleted.' })
    expectStatus(await remove(manual.id), 404)
    expectStatus(await remove(foreign.id, other.vivarium), 404)
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      `${at} gh=8 manual`,
      `${at} kh=6 Other`,
      `${at} ph=7 Probe`,
    ])
  })

  test('ACT-21 a period deleted from a day deletes exactly the measures announced, of another parameter than the filter or of all, and leads back to the page', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph', 'kh'])
    const { device } = await createDevice(vivarium, 'Probe')
    for (const day of ['2026-01-14', '2026-01-15']) {
      for (const time of ['00:00', '12:00', '23:59']) {
        await storeDeviceMeasures(device, `${day}T${time}:00Z`, { temperature: 25, ph: 7 })
      }
    }
    const { device: other } = await createDevice(vivarium, 'Other')
    await storeDeviceMeasures(other, '2026-01-15T12:00:00Z', { kh: 6 })
    await storeMeasures(vivarium, '2026-01-15T13:00:00Z', { ph: 6 })
    const kept = [
      '2026-01-14T00:00:00Z ph=7 Probe',
      '2026-01-14T00:00:00Z temperature=25 Probe',
      '2026-01-14T12:00:00Z ph=7 Probe',
      '2026-01-14T12:00:00Z temperature=25 Probe',
      '2026-01-14T23:59:00Z ph=7 Probe',
      '2026-01-14T23:59:00Z temperature=25 Probe',
      '2026-01-15T12:00:00Z kh=6 Other',
      '2026-01-15T13:00:00Z ph=6 manual',
    ]

    const qs = { tab: 'devices', type: 'temperature', date: '2026-01-15' }
    const { activity } = await activityProps(client, user, vivarium, qs)
    const { period } = await activityDetail<Detail>(client, user, vivarium, 'deviceDay', {
      ...qs,
      ...detailOf(device, '2026-01-15'),
    })
    const announced = (type?: string) =>
      activityDetail(client, user, vivarium, 'periodCount', {
        ...qs,
        periodDevice: device.id,
        periodFrom: period.from,
        periodTo: period.to,
        ...(type ? { periodType: type } : {}),
      })
    const remove = (type: string | null, query: Record<string, string>) =>
      asUser(
        client
          .delete(`/vivariums/${vivarium.id}/devices/${device.id}/measures`)
          .qs(query)
          .json({ ...period, type }),
        user,
        vivarium,
        activityUrl(vivarium)
      )
    const back = `${activityUrl(vivarium)}?tab=devices&type=temperature&date=2026-01-15`

    assert.deepEqual(await announced('ph'), { deviceId: device.id, count: 3 })
    const ofPh = await remove('ph', { activity })
    ofPh.assertHeader('location', back)
    assert.deepEqual(
      await sourcedMeasuresOf(vivarium),
      [
        ...kept,
        '2026-01-15T00:00:00Z temperature=25 Probe',
        '2026-01-15T12:00:00Z temperature=25 Probe',
        '2026-01-15T23:59:00Z temperature=25 Probe',
      ].sort()
    )

    await storeDeviceMeasures(device, '2026-01-15T06:00:00Z', { ph: 7 })
    assert.deepEqual(await announced(), { deviceId: device.id, count: 4 })
    const ofAll = await remove(null, { activity })
    ofAll.assertHeader('location', back)
    assert.deepEqual(await sourcedMeasuresOf(vivarium), kept)

    const fromSensors = await remove(null, {})
    fromSensors.assertHeader('location', `/vivariums/${vivarium.id}/devices`)
  })
})
