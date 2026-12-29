import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Measure from '#models/measure'
import LogEntry from '#models/log_entry'
import type Device from '#models/device'
import type Vivarium from '#models/vivarium'
import type MeasureType from '#models/measure_type'
import db from '@adonisjs/lucid/services/db'
import { logCategoriesFor } from '#catalog/log_categories'
import type { ActivityContext } from '#helpers/activity_context'
import { localDayBounds } from '#helpers/local_days'
import { InhabitantService } from '#services/inhabitant_service'
import { ReadingService, type Reading } from '#services/reading_service'

/**
 * Days per page.
 */
const DAYS_PER_PAGE = 20

/**
 * Above this number of measures, a day of a sensor is shown by hours.
 */
const MAX_DAY_MEASURES = 60

/**
 * The count and the bounds of a group of measures of a sensor.
 */
export interface DeviceAggregate {
  count: number
  min: number
  max: number
}

/**
 * The measures of a sensor over a local day, of one type.
 */
export interface DeviceDay extends DeviceAggregate {
  measureType: Pick<MeasureType, 'id' | 'code' | 'unit' | 'decimals'>
  device: Pick<Device, 'id' | 'name'>
  /**
   * Rounded to the decimals of the type.
   */
  average: number
}

export type ActivityItem =
  | { kind: 'reading'; reading: Reading }
  | { kind: 'entry'; entry: LogEntry }
  | { kind: 'device'; deviceDay: DeviceDay }

/**
 * A local day, "YYYY-MM-DD", with its items in their order.
 */
export interface ActivityDay {
  date: string
  items: ActivityItem[]
}

export interface ActivityPage {
  days: ActivityDay[]
  /**
   * The date of the page of the older days, null without any.
   */
  older: string | null
  /**
   * The page of the more recent days, null without any: its date, null
   * for the start of the list.
   */
  newer: { date: string | null } | null
}

/**
 * The measures of a sensor over a local hour, by its first instant.
 */
export interface DeviceHour extends DeviceAggregate {
  startsAt: DateTime
}

/**
 * A day of a sensor, unfolded: its measures, or its hours when it has
 * more than MAX_DAY_MEASURES of them, the most recent first.
 */
export interface DeviceDayDetail {
  date: string
  device: Device
  measureType: MeasureType
  count: number
  measures: Measure[] | null
  hours: DeviceHour[] | null
}

/**
 * The day of a sensor to unfold.
 */
type DayOfDevice = { date: string; device: Device; measureType: MeasureType; timezone: string }

/**
 * What the days of a page are made of, once its filters are resolved.
 */
interface ActivityFilter {
  readings: boolean
  entries: boolean
  devices: boolean
  typeId: string | null
  category: string | null
  deviceId: string | null
}

/**
 * What was measured on a vivarium and what was done to it, by local day
 * (docs/features/20-activity.md, docs/data-model.md "Activité"). Read
 * only, callable outside HTTP: the caller authorizes with VivariumPolicy.
 */
@inject()
export class ActivityService {
  constructor(
    protected readingService: ReadingService,
    protected inhabitantService: InhabitantService
  ) {}

  /**
   * A page of the activity: the 20 most recent local days that have an
   * item of the tab and of its filters, from the date of the context
   * included, with all their items. Before the first day of activity, the
   * 20 oldest ones. A constant number of queries.
   *
   * @param choices The types and the sensors the filters offer: another
   * type or sensor, or a category that does not apply to the vivarium,
   * lists nothing.
   */
  async page(
    vivarium: Vivarium,
    context: ActivityContext,
    choices: { types: MeasureType[]; devices: Device[] },
    timezone: string
  ): Promise<ActivityPage> {
    const filter = this.filterOf(vivarium, context, choices)
    if (!filter) {
      return { days: [], older: null, newer: null }
    }

    const { date } = context
    let days = await this.localDays(vivarium, filter, timezone, 'older', date)
    let older: string | null = days[DAYS_PER_PAGE] ?? null
    if (days.length === 0 && date !== null) {
      const oldest = await this.localDays(vivarium, filter, timezone, 'newer', null)
      days = oldest.slice(0, DAYS_PER_PAGE).reverse()
      older = null
    }
    days = days.slice(0, DAYS_PER_PAGE)
    if (days.length === 0) {
      return { days: [], older: null, newer: null }
    }

    const more =
      date === null ? [] : await this.localDays(vivarium, filter, timezone, 'newer', days[0])
    return {
      days: await this.itemsOf(vivarium, filter, days, timezone),
      older,
      newer:
        more.length === 0
          ? null
          : { date: more.length > DAYS_PER_PAGE ? more[DAYS_PER_PAGE - 1] : null },
    }
  }

  /**
   * The detail of a day of a sensor, null without any measure of the
   * type.
   */
  async deviceDay(vivarium: Vivarium, day: DayOfDevice): Promise<DeviceDayDetail | null> {
    const { date, device, measureType, timezone } = day
    const measures = await this.deviceMeasures(vivarium, day)
      .orderBy('measured_at', 'desc')
      .limit(MAX_DAY_MEASURES + 1)
    if (measures.length === 0) {
      return null
    }
    if (measures.length <= MAX_DAY_MEASURES) {
      return { date, device, measureType, count: measures.length, measures, hours: null }
    }

    const { from, to } = localDayBounds(date, timezone)
    /**
     * "date_trunc" keeps the offset of the measure: an hour repeated by
     * the change to winter time stays two hours.
     */
    const rows = await db
      .from('measures')
      .where('vivarium_id', vivarium.id)
      .where('device_id', device.id)
      .where('measure_type_id', measureType.id)
      .where('source', 'device')
      .where('measured_at', '>=', from.toJSDate())
      .where('measured_at', '<', to.toJSDate())
      .select(db.raw(`date_trunc('hour', measured_at, ?) as starts_at`, [timezone]))
      .count('* as count')
      .min('value as min')
      .max('value as max')
      .groupBy('starts_at')
      .orderBy('starts_at', 'desc')
    const hours = rows.map((row) => ({
      startsAt: DateTime.fromJSDate(row.starts_at).toUTC(),
      count: Number(row.count),
      min: Number(row.min),
      max: Number(row.max),
    }))
    const count = hours.reduce((total, hour) => total + hour.count, 0)
    return { date, device, measureType, count, measures: null, hours }
  }

  /**
   * The measures of an hour of a day of a sensor, the most recent first.
   */
  async deviceHour(vivarium: Vivarium, day: DayOfDevice, startsAt: DateTime) {
    return this.deviceMeasures(vivarium, day)
      .whereRaw(`date_trunc('hour', measured_at, ?) = ?`, [day.timezone, startsAt.toJSDate()])
      .orderBy('measured_at', 'desc')
  }

  /**
   * The bounds are bound as Date: the day comes from the URL, and the
   * driver writes the years before 1 and after 9999 as PostgreSQL reads
   * them, unlike the ISO format.
   */
  private deviceMeasures(vivarium: Vivarium, day: DayOfDevice) {
    const { from, to } = localDayBounds(day.date, day.timezone)
    return Measure.query()
      .where('vivarium_id', vivarium.id)
      .where('device_id', day.device.id)
      .where('measure_type_id', day.measureType.id)
      .where('source', 'device')
      .where('measured_at', '>=', from.toJSDate())
      .where('measured_at', '<', to.toJSDate())
      .preload('measureType')
      .preload('device')
  }

  /**
   * Null when a filter lets nothing through.
   */
  private filterOf(
    vivarium: Vivarium,
    { tab, type, category, device }: ActivityContext,
    choices: { types: MeasureType[]; devices: Device[] }
  ): ActivityFilter | null {
    const measureType = choices.types.find(({ code }) => code === type)
    const isCategory = logCategoriesFor(vivarium.kind).some(({ code }) => code === category)
    const isDevice = choices.devices.some(({ id }) => id === device)
    if (
      (type !== null && !measureType) ||
      (category !== null && !isCategory) ||
      (device !== null && !isDevice)
    ) {
      return null
    }
    return {
      readings: (tab === 'all' || tab === 'readings') && category === null,
      entries: (tab === 'all' || tab === 'log') && type === null,
      devices: tab === 'devices',
      typeId: measureType?.id ?? null,
      category,
      deviceId: device,
    }
  }

  /**
   * The local days that have an item, one more than a page, walking away
   * from a day: "older", from it included to the oldest, or from the most
   * recent one without it; "newer", from the one after it to the most
   * recent, or from the oldest one without it.
   *
   * Each step looks for the nearest item beyond the day already found, in
   * an index: neither the measures of a day nor those of the older days
   * are read, and the database gets one query.
   */
  private async localDays(
    vivarium: Vivarium,
    filter: ActivityFilter,
    timezone: string,
    direction: 'older' | 'newer',
    date: string | null
  ) {
    const older = direction === 'older'
    /**
     * First instant of a local day: a midnight skipped by a change of
     * time gives the instant of the change, and the first occurrence of a
     * repeated one is an hour before the one PostgreSQL chooses.
     */
    const startOf = (day: string) =>
      `(select case
          when cast((midnight - interval '1 hour') at time zone :timezone as date) = ${day}
          then midnight - interval '1 hour'
          else midnight
        end
        from (select cast(${day} as timestamp) at time zone :timezone as midnight) as start)`
    const nearest = (table: string, instant: string, conditions: string, limit: string) =>
      `(select ${instant} as at from ${table}
        where vivarium_id = :vivariumId ${conditions}
          and ${instant} ${older ? '<' : '>='} ${limit}
        order by ${instant} ${older ? 'desc' : 'asc'}
        limit 1)`
    const nearestItem = (limit: string) => {
      const sources = [
        ...(filter.readings || filter.devices
          ? [
              nearest(
                'measures',
                'measured_at',
                [
                  `and source = '${filter.devices ? 'device' : 'manual'}'`,
                  ...(filter.typeId ? ['and measure_type_id = :typeId'] : []),
                  ...(filter.deviceId ? ['and device_id = :deviceId'] : []),
                ].join(' '),
                limit
              ),
            ]
          : []),
        ...(filter.entries
          ? [
              nearest(
                'log_entries',
                'occurred_at',
                filter.category ? 'and category = :category' : '',
                limit
              ),
            ]
          : []),
      ]
      return `(select ${older ? 'max' : 'min'}(at) as at from (${sources.join(' union all ')}) as items)`
    }
    const start =
      date === null
        ? `cast('${older ? '' : '-'}infinity' as timestamptz)`
        : startOf('(cast(:date as date) + 1)')

    const { rows } = await db.rawQuery(
      `with recursive days as (
        select cast(at at time zone :timezone as date) as day, 1 as position
        from ${nearestItem(start)} as first
        where at is not null
        union all
        select cast(next.at at time zone :timezone as date), days.position + 1
        from days
        cross join lateral ${nearestItem(startOf(older ? 'days.day' : '(days.day + 1)'))} as next
        where days.position <= :size and next.at is not null
      )
      select to_char(day, 'YYYY-MM-DD') as day from days order by position`,
      {
        vivariumId: vivarium.id,
        typeId: filter.typeId,
        deviceId: filter.deviceId,
        category: filter.category,
        timezone,
        date,
        size: DAYS_PER_PAGE,
      }
    )
    return (rows as { day: string }[]).map(({ day }) => day)
  }

  /**
   * All the items of consecutive days of activity, the most recent first:
   * at the same instant, the reading before the entries, and these by
   * descending id; the sensors by name, then their types in catalog
   * order.
   */
  private async itemsOf(
    vivarium: Vivarium,
    filter: ActivityFilter,
    dates: string[],
    timezone: string
  ): Promise<ActivityDay[]> {
    const { from } = localDayBounds(dates.at(-1)!, timezone)
    const { to } = localDayBounds(dates[0], timezone)
    const days = new Map(dates.map((date): [string, ActivityItem[]] => [date, []]))
    const dayOf = (instant: DateTime) => days.get(instant.setZone(timezone).toISODate()!)

    if (filter.devices) {
      for (const { date, ...deviceDay } of await this.deviceDays(
        vivarium,
        filter,
        { from, to },
        timezone
      )) {
        days.get(date)?.push({ kind: 'device', deviceDay })
      }
    } else {
      const readings = filter.readings
        ? await this.readingService.between(vivarium, { from, to, typeId: filter.typeId })
        : []
      const entries = filter.entries
        ? await this.entriesBetween(vivarium, { from, to, category: filter.category })
        : []
      const items = [
        ...readings.map((reading) => ({
          at: reading.measuredAt,
          item: { kind: 'reading' as const, reading },
        })),
        ...entries.map((entry) => ({
          at: entry.occurredAt,
          item: { kind: 'entry' as const, entry },
        })),
      ].sort((one, other) => other.at.toMillis() - one.at.toMillis())
      for (const { at, item } of items) {
        dayOf(at)?.push(item)
      }
    }

    /**
     * A day whose items were deleted since it was found is left out.
     */
    return [...days].flatMap(([date, items]) => (items.length > 0 ? [{ date, items }] : []))
  }

  private async entriesBetween(
    vivarium: Vivarium,
    { from, to, category }: { from: DateTime; to: DateTime; category: string | null }
  ) {
    const entries = await LogEntry.query()
      .where('vivarium_id', vivarium.id)
      .if(category, (query) => query.where('category', category!))
      .where('occurred_at', '>=', from.toISO()!)
      .where('occurred_at', '<', to.toISO()!)
      .orderBy('occurred_at', 'desc')
      .orderBy('id', 'desc')
      .preload('author')
      .preload('inhabitant')
      .preload('photos', (query) => query.preload('author'))
    await this.inhabitantService.addCounts(entries)
    return entries
  }

  /**
   * One row per local day, sensor and type, aggregated by the database.
   */
  private async deviceDays(
    vivarium: Vivarium,
    filter: ActivityFilter,
    { from, to }: { from: DateTime; to: DateTime },
    timezone: string
  ): Promise<(DeviceDay & { date: string })[]> {
    const { rows } = await db.rawQuery(
      `select days.*, d.name, t.code, t.unit, t.decimals,
        round(days.average, t.decimals) as rounded
      from (
        select to_char(measured_at at time zone :timezone, 'YYYY-MM-DD') as day,
          device_id, measure_type_id,
          count(*) as count, min(value) as min, max(value) as max, avg(value) as average
        from measures
        where vivarium_id = :vivariumId and source = 'device'
          ${filter.typeId ? 'and measure_type_id = :typeId' : ''}
          ${filter.deviceId ? 'and device_id = :deviceId' : ''}
          and measured_at >= :from and measured_at < :to
        group by 1, 2, 3
      ) as days
      join devices d on d.id = days.device_id
      join measure_types t on t.id = days.measure_type_id
      order by days.day desc, lower(d.name), d.id, t.position`,
      {
        vivariumId: vivarium.id,
        typeId: filter.typeId,
        deviceId: filter.deviceId,
        timezone,
        from: from.toISO()!,
        to: to.toISO()!,
      }
    )
    return (rows as Record<string, any>[]).map((row) => ({
      date: row.day,
      device: { id: row.device_id, name: row.name },
      measureType: {
        id: row.measure_type_id,
        code: row.code,
        unit: row.unit,
        decimals: row.decimals,
      },
      count: Number(row.count),
      min: Number(row.min),
      max: Number(row.max),
      average: Number(row.rounded),
    }))
  }
}
