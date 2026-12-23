import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { storeEntry } from '#tests/helpers/log'
import { countQueries } from '#tests/helpers/schedule'
import { createDevice, storeDeviceMeasures } from '#tests/helpers/devices'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { activityProps, outline, type ActivityProps } from '#tests/helpers/activity'

const LAST = DateTime.fromISO('2026-06-30', { zone: 'utc' })

/**
 * The local day of the nth day of activity, one day out of two, 0 for the
 * most recent.
 */
function day(index: number) {
  return LAST.minus({ days: index * 2 }).toISODate()!
}

function days(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, index) => day(first + index))
}

function datesOf({ days: shown }: ActivityProps) {
  return shown.map(({ date }) => date)
}

/**
 * A vivarium with "count" days of activity: a reading of the pH the even
 * ones, a pruning the odd ones.
 */
async function vivariumWithDays(count: number) {
  const tracking = await vivariumTracking(['ph', 'temperature'])
  for (let index = 0; index < count; index++) {
    await (index % 2 === 0
      ? storeMeasures(tracking.vivarium, `${day(index)}T12:00:00Z`, { ph: 7 })
      : storeEntry(tracking.vivarium, tracking.user, 'pruning', `${day(index)}T12:00:00Z`))
  }
  return tracking
}

/**
 * The days of the activity of a vivarium, page by page
 * (docs/features/20-activity.md).
 */
test.group('Activity: days', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('ACT-10 a page has 20 days of activity with all their items, counting only those of the filter', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithDays(45)
    for (let minute = 10; minute < 40; minute++) {
      await storeEntry(vivarium, user, 'pruning', `${day(19)}T09:${minute}:00Z`)
    }

    const all = await activityProps(client, user, vivarium)
    assert.deepEqual(datesOf(all), days(0, 19))
    assert.lengthOf(all.days[19].items, 31)

    const filtered = await activityProps(client, user, vivarium, { type: 'ph' })
    assert.deepEqual(
      datesOf(filtered),
      days(0, 39).filter((_, index) => index % 2 === 0)
    )
    assert.deepEqual(filtered.older, { type: 'ph', date: day(40) })

    const { device } = await createDevice(vivarium, 'Probe')
    for (let index = 0; index < 22; index++) {
      await storeDeviceMeasures(device, `${day(index)}T12:00:00Z`, { temperature: 25 })
      await storeDeviceMeasures(device, `${day(index)}T13:00:00Z`, { temperature: 25 })
    }
    const devices = await activityProps(client, user, vivarium, { tab: 'devices' })
    assert.deepEqual(datesOf(devices), days(0, 19))
    assert.deepEqual(devices.older, { tab: 'devices', date: day(20) })
  })

  test('ACT-11 the older days then the more recent ones are walked without any missing nor repeated, back to the start without a date', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithDays(45)

    const first = await activityProps(client, user, vivarium)
    assert.deepEqual(datesOf(first), days(0, 19))
    assert.isNull(first.newer)
    const second = await activityProps(client, user, vivarium, first.older!)
    assert.deepEqual(datesOf(second), days(20, 39))
    const third = await activityProps(client, user, vivarium, second.older!)
    assert.deepEqual(datesOf(third), days(40, 44))
    assert.isNull(third.older)

    const back = await activityProps(client, user, vivarium, third.newer!)
    assert.deepEqual(datesOf(back), days(20, 39))
    assert.deepEqual(back.newer, {})
    assert.deepEqual(datesOf(await activityProps(client, user, vivarium, back.newer!)), days(0, 19))

    const { user: other, vivarium: short } = await vivariumWithDays(20)
    const single = await activityProps(client, other, short)
    assert.deepEqual([single.older, single.newer], [null, null])
    const inside = await activityProps(client, other, short, { date: day(5), tab: 'all' })
    assert.deepEqual(datesOf(inside), days(5, 19))
    assert.deepEqual([inside.older, inside.newer], [null, {}])
  })

  test('ACT-12 the list starts at the asked date or at the nearest day of activity before it, is never empty because of it, and ignores a malformed one', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithDays(45)
    const page = (qs: Record<string, string>) => activityProps(client, user, vivarium, qs)
    const between = LAST.minus({ days: 5 }).toISODate()!

    assert.deepEqual(datesOf(await page({ date: day(3) })), days(3, 22))
    assert.deepEqual(datesOf(await page({ date: between })), days(3, 22))
    const filtered = await page({ date: between, type: 'ph' })
    assert.equal(filtered.days[0].date, day(4))
    assert.deepEqual(filtered.filters.type, 'ph')

    for (const date of ['2026-07-15', '9999-12-31']) {
      const after = await page({ date })
      assert.deepEqual(datesOf(after), days(0, 19), date)
      assert.isNull(after.newer, date)
    }
    for (const date of ['2025-01-01', '0001-01-01']) {
      const before = await page({ date })
      assert.deepEqual(datesOf(before), days(25, 44), date)
      assert.isNull(before.older, date)
      assert.deepEqual(before.newer, { date: day(5) }, date)
    }
    for (const date of ['yesterday', '2026-02-30', '2026-6-1', '0000-01-01']) {
      const malformed = await page({ date })
      assert.isNull(malformed.date, date)
      assert.deepEqual(datesOf(malformed), days(0, 19), date)
    }
  })

  test('ACT-12 the days are the local ones of a time zone where midnight is skipped or repeated', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    /**
     * In Santiago, 2026-09-06 starts at 01:00 (04:00Z), and the hour from
     * 23:00 to midnight of 2026-04-04 is repeated: 2026-04-05 starts at
     * 04:00Z. In Havana, 2026-11-01 has its first hour twice, from 04:00Z.
     */
    await user.merge({ timezone: 'America/Santiago' }).save()
    for (const instant of [
      '2026-04-05T03:30:00Z',
      '2026-04-05T04:00:00Z',
      '2026-09-06T03:59:00Z',
      '2026-09-06T04:00:00Z',
    ]) {
      await storeMeasures(vivarium, instant, { ph: 7 })
    }
    const santiago = [
      '2026-09-06: 04:00 ph=7',
      '2026-09-05: 03:59 ph=7',
      '2026-04-05: 04:00 ph=7',
      '2026-04-04: 03:30 ph=7',
    ]
    for (const [index, line] of santiago.entries()) {
      const { days: shown } = await activityProps(client, user, vivarium, {
        date: line.slice(0, 10),
      })
      assert.deepEqual(outline(shown), santiago.slice(index))
    }

    const other = await vivariumTracking(['ph'])
    await other.user.merge({ timezone: 'America/Havana' }).save()
    for (const instant of [
      '2026-11-01T03:59:00Z',
      '2026-11-01T04:00:00Z',
      '2026-11-01T05:30:00Z',
    ]) {
      await storeMeasures(other.vivarium, instant, { ph: 7 })
    }
    const havana = await activityProps(client, other.user, other.vivarium)
    assert.deepEqual(outline(havana.days), [
      '2026-11-01: 05:30 ph=7, 04:00 ph=7',
      '2026-10-31: 03:59 ph=7',
    ])
  })

  test('the number of queries of each tab depends neither on the days nor on the items', async ({
    client,
    assert,
  }) => {
    const few = await vivariumWithDays(3)
    const many = await vivariumWithDays(45)
    for (const [{ vivarium }, count] of [
      [few, 2],
      [many, 30],
    ] as const) {
      for (const hour of ['13', '14']) {
        const { device } = await createDevice(vivarium, `Probe ${hour}`)
        for (let index = 0; index < count; index++) {
          await storeDeviceMeasures(device, `${day(index)}T${hour}:00:00Z`, {
            temperature: 25,
            ph: 7,
          })
        }
      }
    }
    /**
     * The first request of a user may have queries of its own.
     */
    for (const { user, vivarium } of [few, many]) {
      await activityProps(client, user, vivarium)
    }

    for (const tab of ['all', 'readings', 'log', 'devices']) {
      const queries = async ({ user, vivarium }: typeof few) => ({
        start: await countQueries(() => activityProps(client, user, vivarium, { tab })),
        dated: await countQueries(() =>
          activityProps(client, user, vivarium, { tab, date: day(1) })
        ),
      })
      assert.deepEqual(await queries(many), await queries(few), tab)
    }
  })
})
