import { DateTime, type DurationLike } from 'luxon'
import { inject } from '@adonisjs/core'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import MeasureType from '#models/measure_type'
import { MeasureTypeCatalog } from '#catalog/measure_types'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import {
  NOT_DUE,
  SCHEDULE_DURATIONS,
  TARGET_BOUNDS,
  dueOf,
  targetStatus,
  type DueStatus,
  type Schedule,
  type TargetRange,
  type TargetStatus,
} from '#models/tracked_measure'

/**
 * Ranges of a chart (docs/CONTEXT.md), as in its URL ("?range=").
 */
export const CHART_RANGES = ['24h', '7d', '30d', '3m', '6m', '1y', 'all'] as const
export type ChartRange = (typeof CHART_RANGES)[number]
export const DEFAULT_CHART_RANGE: ChartRange = '30d'

/**
 * Above this number of measures in a range, the series is aggregated
 * (docs/data-model.md explains the figure).
 */
export const MAX_CHART_POINTS = 500

const RANGE_DURATIONS: Record<Exclude<ChartRange, 'all' | '24h'>, DurationLike> = {
  '7d': { days: 7 },
  '30d': { days: 30 },
  '3m': { months: 3 },
  '6m': { months: 6 },
  '1y': { years: 1 },
}

/**
 * Intervals of less than a day that an aggregation may use, in minutes,
 * from the smallest. Beyond them, intervals are whole local days.
 */
const SUB_DAY_INTERVALS = [1, 5, 15, 30, 60, 180, 360, 720]

const DAY_MS = 24 * 3600 * 1000

export interface SeriesPoint {
  measuredAt: DateTime
  value: number
}

/**
 * An interval of an aggregated series, from "start" included to "end"
 * excluded, with the average (rounded to the decimals of the type), the
 * minimum and the maximum of its measures.
 */
export interface SeriesBin {
  start: DateTime
  end: DateTime
  average: number
  min: number
  max: number
  count: number
}

/**
 * Where a measure comes from: a reading, or a sensor, named
 * (docs/features/12-sensors.md).
 */
export type MeasureSource = { source: 'manual' } | { source: 'device'; deviceName: string }

export interface SeriesStats {
  count: number
  min: number
  max: number
  average: number
  last: SeriesPoint
  lastSource: MeasureSource
  /**
   * Largest difference between two consecutive measures of the range,
   * the most recent one on a tie; null with a single measure.
   */
  largestVariation: { from: SeriesPoint; to: SeriesPoint; delta: number } | null
}

/**
 * The series of a chart: raw "points" when the range has at most
 * MAX_CHART_POINTS measures (or the "maxPoints" asked), otherwise "bins"
 * of "interval". Empty
 * without any measure in the range ("stats" null).
 */
export interface MeasureSeries {
  range: ChartRange
  start: DateTime
  end: DateTime
  interval: { unit: 'minute' | 'hour' | 'day'; size: number } | null
  points: SeriesPoint[]
  bins: SeriesBin[]
  stats: SeriesStats | null
  /**
   * Bounds of the value axis, from the raw measures of the range and the
   * target range; null without any measure.
   */
  valueAxis: ValueAxis | null
  /**
   * Target range of the tracked measure (docs/features/10-target-ranges.md),
   * null for a type no longer tracked.
   */
  targetRange: TargetRange | null
  /**
   * Status of the last value of the type against the target range,
   * whatever the range of the chart; null without any bound or value.
   */
  status: TargetStatus | null
  /**
   * Level of the tracked measure against its schedule
   * (docs/features/14-measure-schedule.md), whatever the range of the
   * chart; null without any duration, for a type no longer tracked and on
   * an archived vivarium.
   */
  dueStatus: DueStatus | null
}

/**
 * Lowest and highest values of the value axis of a chart or a sparkline.
 */
export type ValueAxis = [number, number]

/**
 * A tile of the dashboard (docs/CONTEXT.md): the last value of a tracked
 * measure, its variation from the previous measure, its target range and
 * the status of its last value (docs/features/10-target-ranges.md), its
 * schedule, its due date and its level, none of both on an archived
 * vivarium (docs/features/14-measure-schedule.md), and
 * the measures of the last 30 days ("sparkline": the bounds of the 30d
 * range, its time axis, and its points, empty below 2 measures).
 */
export interface Tile {
  measureType: MeasureType
  targetRange: TargetRange
  status: TargetStatus | null
  schedule: Schedule
  dueAt: DateTime | null
  dueStatus: DueStatus | null
  last: SeriesPoint | null
  lastSource: MeasureSource | null
  /**
   * From the previous measure, or over 24 hours for a last value of a
   * sensor ("variationPeriod").
   */
  variation: number | null
  variationPeriod: 'previous' | 'day'
  sparkline: {
    start: DateTime
    end: DateTime
    points: SeriesPoint[]
    valueAxis: ValueAxis | null
  }
}

interface Options {
  /**
   * IANA time zone of the user: ranges and intervals of a day or more
   * are local days.
   */
  timezone: string
  /**
   * The instant of the request, taken once by the caller and shared by
   * all it computes; that of the call by default.
   */
  now?: DateTime
  /**
   * Measures of a range beyond which its series is aggregated:
   * MAX_CHART_POINTS for a chart, fewer for an assistant
   * (docs/features/08-mcp.md).
   */
  maxPoints?: number
  /**
   * Target range of the tracked measure of a chart: its value axis covers
   * the target range.
   */
  targetRange?: TargetRange | null
  /**
   * Schedule of the tracked measure of a chart, for its level.
   */
  schedule?: Schedule | null
  /**
   * Intervals at most of an aggregated series: "maxPoints" by default.
   */
  maxIntervals?: number
}

interface MeasureRow {
  measure_type_id: string
  value: string
  measured_at: Date
}

/**
 * Above this number of measures over the 30 days of a tile, its sparkline
 * shows the averages of SPARKLINE_INTERVAL intervals
 * (docs/features/12-sensors.md).
 */
export const MAX_SPARKLINE_POINTS = 100

/**
 * The smallest interval of the charts that cuts 30 days into at most
 * MAX_SPARKLINE_POINTS intervals.
 */
const SPARKLINE_INTERVAL = '12 hours'

/**
 * The variation of a last value of a sensor is taken against the last
 * measure between these two durations before it (docs/features/12-sensors.md).
 */
const DAY_VARIATION_WINDOW = { from: '48 hours', to: '24 hours' }

/**
 * Last values and series of the measures of a vivarium, callable outside
 * HTTP (docs/features/07-charts.md). The caller authorizes with
 * VivariumPolicy. Read-only: allowed on an archived vivarium.
 */
@inject()
export class MeasureSeriesService {
  constructor(
    protected trackedMeasureService: TrackedMeasureService,
    protected catalog: MeasureTypeCatalog
  ) {}

  /**
   * The range of the URL, the default one when missing or invalid.
   */
  static parseRange(value: unknown): ChartRange {
    return CHART_RANGES.find((range) => range === value) ?? DEFAULT_CHART_RANGE
  }

  /**
   * One tile per tracked measure, in their order. A constant number of
   * queries whatever the number of tracked measures.
   */
  async tiles(vivarium: Vivarium, { timezone, now = DateTime.now() }: Options): Promise<Tile[]> {
    const tracked = await this.trackedMeasureService.list(vivarium)
    if (tracked.length === 0) {
      return []
    }
    const typeIds = tracked.map(({ measureTypeId }) => measureTypeId)

    /**
     * The last two measures of each tracked type, read backwards on the
     * unique index: the cost depends on the number of tracked measures,
     * not on the number of measures of the vivarium. Most recent first.
     */
    const recentRows: (MeasureRow & SourceRow)[] = await db
      .from('tracked_measures as t')
      .joinRaw(
        `cross join lateral (
          select m.value, m.measured_at, m.source, d.name as device_name from measures m
          left join devices d on d.id = m.device_id
          where m.vivarium_id = t.vivarium_id and m.measure_type_id = t.measure_type_id
          order by m.measured_at desc
          limit 2
        ) as recent`
      )
      .select(
        't.measure_type_id',
        'recent.value',
        'recent.measured_at',
        'recent.source',
        'recent.device_name'
      )
      .where('t.vivarium_id', vivarium.id)
      .orderBy('recent.measured_at', 'desc')

    /**
     * For each tracked type, the measure a day before its last value:
     * the reference of the variation of a last value of a sensor.
     */
    const dayBeforeRows: { measure_type_id: string; value: string }[] = await db
      .from('tracked_measures as t')
      .joinRaw(
        `cross join lateral (
          select m.measured_at from measures m
          where m.vivarium_id = t.vivarium_id and m.measure_type_id = t.measure_type_id
          order by m.measured_at desc
          limit 1
        ) as last`
      )
      .joinRaw(
        `cross join lateral (
          select m.value from measures m
          where m.vivarium_id = t.vivarium_id and m.measure_type_id = t.measure_type_id
            and m.measured_at between last.measured_at - ?::interval
              and last.measured_at - ?::interval
          order by m.measured_at desc
          limit 1
        ) as reference`,
        [DAY_VARIATION_WINDOW.from, DAY_VARIATION_WINDOW.to]
      )
      .select('t.measure_type_id', 'reference.value')
      .where('t.vivarium_id', vivarium.id)

    const sparklineStart = this.rangeStart('30d', timezone, now)
    const sparklineEnd = now.toUTC()
    const sparklineRows = await this.sparklineRows(vivarium, typeIds, sparklineStart, sparklineEnd)

    return tracked.map(({ measureType, targetRange, schedule }) => {
      const ofType = (row: { measure_type_id: string }) => row.measure_type_id === measureType.id
      const [last, previous] = recentRows.filter(ofType)
      const fromDevice = last?.source === 'device'
      const reference = fromDevice ? dayBeforeRows.find(ofType) : previous
      const sparkline = sparklineRows.filter(ofType).map(toPoint)
      const values = sparkline.map(({ value }) => value)
      const lastPoint = last ? toPoint(last) : null
      return {
        measureType,
        targetRange,
        status: targetStatus(targetRange, lastPoint?.value ?? null),
        schedule,
        ...(vivarium.isArchived ? NOT_DUE : dueOf(schedule, lastPoint?.measuredAt ?? null, now)),
        last: lastPoint,
        lastSource: last ? sourceOf(last) : null,
        variation:
          last && reference
            ? round(Number(last.value) - Number(reference.value), measureType.decimals)
            : null,
        variationPeriod: fromDevice ? ('day' as const) : ('previous' as const),
        sparkline: {
          start: sparklineStart,
          end: sparklineEnd,
          points: sparkline.length >= 2 ? sparkline : [],
          valueAxis:
            sparkline.length >= 2
              ? this.valueAxis(measureType, Math.min(...values), Math.max(...values))
              : null,
        },
      }
    })
  }

  /**
   * The measures of the tracked types over the 30 days of the tiles, in
   * one query, oldest first: raw for a type with at most
   * MAX_SPARKLINE_POINTS of them, else the averages of SPARKLINE_INTERVAL
   * intervals from the start of the range (absolute time, as the
   * intervals of less than a day of a chart), rounded to the decimals of
   * the type and placed at the start of their interval.
   */
  private async sparklineRows(
    vivarium: Vivarium,
    typeIds: string[],
    start: DateTime,
    end: DateTime
  ): Promise<MeasureRow[]> {
    const result = await db.rawQuery(
      `with ranged as (
        select m.measure_type_id, m.value, m.measured_at,
          count(*) over (partition by m.measure_type_id) as total
        from measures m
        where m.vivarium_id = :vivariumId
          and m.measure_type_id = any(cast(:typeIds as uuid[]))
          and m.measured_at >= :start and m.measured_at <= :end
      )
      select measure_type_id, value, measured_at from ranged where total <= :max
      union all
      select r.measure_type_id, round(avg(r.value), mt.decimals) as value,
        date_bin(cast(:interval as interval), r.measured_at, cast(:start as timestamptz)) as measured_at
      from ranged r
      join measure_types mt on mt.id = r.measure_type_id
      where r.total > :max
      group by r.measure_type_id, mt.decimals, 3
      order by measured_at asc`,
      {
        vivariumId: vivarium.id,
        typeIds,
        start: start.toISO()!,
        end: end.toISO()!,
        max: MAX_SPARKLINE_POINTS,
        interval: SPARKLINE_INTERVAL,
      }
    )
    return result.rows
  }

  /**
   * The type of a chart, its tracked measure (null when no longer
   * tracked) and the tracked types to navigate to, in their order. Null
   * when the code is unknown, or when the type is neither tracked nor
   * measured on the vivarium.
   */
  async chartTypes(vivarium: Vivarium, code: string) {
    const trackedMeasures = await this.trackedMeasureService.list(vivarium)
    const tracked = trackedMeasures.map(({ measureType }) => measureType)
    const trackedMeasure = trackedMeasures.find(({ measureType }) => measureType.code === code)
    if (trackedMeasure) {
      return { measureType: trackedMeasure.measureType, trackedMeasure, tracked }
    }
    const measureType = await MeasureType.query()
      .where('code', code)
      .whereExists((query) =>
        query
          .from('measures')
          .where('vivarium_id', vivarium.id)
          .whereColumn('measure_type_id', 'measure_types.id')
      )
      .first()
    return measureType ? { measureType, trackedMeasure: null, tracked } : null
  }

  /**
   * The series and statistics of a type over a range.
   */
  async series(
    vivarium: Vivarium,
    measureType: MeasureType,
    range: ChartRange,
    {
      timezone,
      now = DateTime.now(),
      maxPoints = MAX_CHART_POINTS,
      maxIntervals = maxPoints,
      targetRange = null,
      schedule = null,
    }: Options
  ): Promise<MeasureSeries> {
    const start = await this.seriesStart(vivarium, measureType, range, timezone, now)
    const last = await this.lastMeasure(vivarium, measureType, targetRange, schedule)
    const status = targetRange ? targetStatus(targetRange, last?.value ?? null) : null
    const { dueStatus } =
      schedule && !vivarium.isArchived ? dueOf(schedule, last?.measuredAt ?? null, now) : NOT_DUE
    const empty = {
      range,
      start,
      end: now,
      interval: null,
      points: [],
      bins: [],
      stats: null,
      valueAxis: null,
      targetRange,
      status,
      dueStatus,
    }
    if (!start) {
      return { ...empty, start: now }
    }

    const inRange = () =>
      db
        .from('measures')
        .where('vivarium_id', vivarium.id)
        .where('measure_type_id', measureType.id)
        .where('measured_at', '>=', start.toISO()!)
        .where('measured_at', '<=', now.toISO()!)

    const stats = await this.stats(inRange, measureType.decimals)
    if (!stats) {
      return { ...empty, start }
    }
    /**
     * The axis covers the bounds of the target range
     * (docs/features/10-target-ranges.md), not the alert limits.
     */
    const covered = [targetRange?.targetMin, targetRange?.targetMax].filter(
      (bound): bound is number => bound !== null && bound !== undefined
    )
    const valueAxis = this.valueAxis(
      measureType,
      Math.min(stats.min, ...covered),
      Math.max(stats.max, ...covered)
    )

    if (stats.count <= maxPoints) {
      const rows: MeasureRow[] = await inRange()
        .select('measure_type_id', 'value', 'measured_at')
        .orderBy('measured_at', 'asc')
      return { ...empty, start, points: rows.map(toPoint), stats, valueAxis }
    }

    const interval = this.interval(start, now, maxIntervals)
    /**
     * Intervals of a day or more are binned on the local time, where
     * every day lasts 24 hours, then converted back to instants.
     */
    const zone = interval.unit === 'day' ? timezone : 'UTC'
    const stride = `${interval.size} ${interval.unit}s`
    const origin = start.setZone(zone).toFormat("yyyy-MM-dd'T'HH:mm:ss")
    const binned = inRange().select(
      db.raw('date_bin(?::interval, measured_at at time zone ?, ?::timestamp) as bin', [
        stride,
        zone,
        origin,
      ]),
      'value'
    )
    const rows: {
      start: Date
      end: Date
      average: string
      min: string
      max: string
      count: number
    }[] = await db
      .from(binned.as('binned'))
      .select(
        db.raw('bin at time zone ? as start', [zone]),
        db.raw('(bin + ?::interval) at time zone ? as end', [stride, zone]),
        db.raw('round(avg(value), ?) as average', [measureType.decimals]),
        db.raw('min(value) as min'),
        db.raw('max(value) as max'),
        db.raw('count(*)::int as count')
      )
      .groupBy('bin')
      .orderBy('bin', 'asc')

    return {
      ...empty,
      start,
      interval,
      bins: rows.map((row) => ({
        start: DateTime.fromJSDate(row.start).toUTC(),
        end: DateTime.fromJSDate(row.end).toUTC(),
        average: Number(row.average),
        min: Number(row.min),
        max: Number(row.max),
        count: row.count,
      })),
      stats,
      valueAxis,
    }
  }

  /**
   * The value axis of a chart or a sparkline (docs/features/07-charts.md):
   * from the lowest to the highest value, widened to the minimum span of
   * the type around their middle, then shifted to stay within its bounds
   * of plausibility.
   */
  protected valueAxis(measureType: MeasureType, lowest: number, highest: number): ValueAxis {
    const { minSpan, min, max } = this.catalog.find(measureType.code)!
    if (highest - lowest >= minSpan) {
      return [lowest, highest]
    }
    const middle = (lowest + highest) / 2
    const low = Math.min(Math.max(middle - minSpan / 2, min), max - minSpan)
    /**
     * Half the span may have one more decimal than the values.
     */
    const decimals = measureType.decimals + 1
    return [round(low, decimals), round(low + minSpan, decimals)]
  }

  /**
   * The last measure of a type on the vivarium, whatever the range of
   * the chart, read only when its tracked measure has a bound or a
   * duration: without any, there is neither status nor level.
   */
  private async lastMeasure(
    vivarium: Vivarium,
    measureType: MeasureType,
    range: TargetRange | null,
    schedule: Schedule | null
  ): Promise<SeriesPoint | null> {
    const hasBound = range !== null && TARGET_BOUNDS.some((bound) => range[bound] !== null)
    const hasDuration =
      schedule !== null && SCHEDULE_DURATIONS.some((duration) => schedule[duration] !== null)
    if (!hasBound && !hasDuration) {
      return null
    }
    const row = await db
      .from('measures')
      .where('vivarium_id', vivarium.id)
      .where('measure_type_id', measureType.id)
      .orderBy('measured_at', 'desc')
      .select('value', 'measured_at')
      .first()
    return row ? toPoint(row) : null
  }

  /**
   * Start of a range: the local midnight that makes it last its duration
   * up to today included ("7d" is today and the 6 days before). "24h"
   * is the last 24 hours, to the minute. "all" starts on the local day of
   * the first measure, null without any.
   */
  private async seriesStart(
    vivarium: Vivarium,
    measureType: MeasureType,
    range: ChartRange,
    timezone: string,
    now: DateTime
  ) {
    if (range !== 'all') {
      return this.rangeStart(range, timezone, now)
    }
    const row = await db
      .from('measures')
      .where('vivarium_id', vivarium.id)
      .where('measure_type_id', measureType.id)
      .min('measured_at as first')
      .first()
    return row?.first
      ? DateTime.fromJSDate(row.first).setZone(timezone).startOf('day').toUTC()
      : null
  }

  /**
   * The shortest range of a chart that contains everything since an
   * instant, "all" beyond the others: a whole day of a sensor
   * (docs/features/20-activity.md).
   */
  shortestRangeFrom(start: DateTime, timezone: string, now: DateTime): ChartRange {
    return CHART_RANGES.find(
      (range) => range === 'all' || this.rangeStart(range, timezone, now) <= start
    )!
  }

  private rangeStart(range: Exclude<ChartRange, 'all'>, timezone: string, now: DateTime) {
    if (range === '24h') {
      return now.toUTC().minus({ hours: 24 }).startOf('minute')
    }
    return now
      .setZone(timezone)
      .startOf('day')
      .minus(RANGE_DURATIONS[range])
      .plus({ days: 1 })
      .toUTC()
  }

  /**
   * The smallest interval that cuts the range into at most "maxIntervals"
   * intervals. In whole days from one day: a local day lasts at most 25
   * hours, hence the extra day in the count.
   */
  private interval(
    start: DateTime,
    end: DateTime,
    maxIntervals: number
  ): NonNullable<MeasureSeries['interval']> {
    const span = end.toMillis() - start.toMillis()
    const minutes = SUB_DAY_INTERVALS.find(
      (size) => Math.ceil(span / (size * 60 * 1000)) <= maxIntervals
    )
    if (minutes) {
      return minutes % 60 === 0
        ? { unit: 'hour', size: minutes / 60 }
        : { unit: 'minute', size: minutes }
    }
    return { unit: 'day', size: Math.ceil((span / DAY_MS + 1) / maxIntervals) }
  }

  private async stats(
    inRange: () => ReturnType<typeof db.from>,
    decimals: number
  ): Promise<SeriesStats | null> {
    const totals = await inRange()
      .select(
        db.raw('count(*)::int as count'),
        db.raw('min(value) as min'),
        db.raw('max(value) as max'),
        db.raw('round(avg(value), ?) as average', [decimals])
      )
      .first()
    if (!totals || totals.count === 0) {
      return null
    }

    /**
     * The name of its sensor read by a subquery: a join would make the
     * columns of the range ambiguous.
     */
    const last: MeasureRow & SourceRow = await inRange()
      .select(
        'measure_type_id',
        'value',
        'measured_at',
        'source',
        db.raw('(select d.name from devices d where d.id = measures.device_id) as device_name')
      )
      .orderBy('measured_at', 'desc')
      .first()

    const consecutive = inRange().select(
      'value',
      'measured_at',
      db.raw('lag(value) over (order by measured_at) as previous_value'),
      db.raw('lag(measured_at) over (order by measured_at) as previous_measured_at')
    )
    const variation:
      | { value: string; measured_at: Date; previous_value: string; previous_measured_at: Date }
      | undefined = await db
      .from(consecutive.as('consecutive'))
      .select('*')
      .whereNotNull('previous_measured_at')
      .orderByRaw('abs(value - previous_value) desc, measured_at desc')
      .first()

    return {
      count: totals.count,
      min: Number(totals.min),
      max: Number(totals.max),
      average: Number(totals.average),
      last: toPoint(last),
      lastSource: sourceOf(last),
      largestVariation: variation
        ? {
            from: {
              measuredAt: DateTime.fromJSDate(variation.previous_measured_at).toUTC(),
              value: Number(variation.previous_value),
            },
            to: toPoint(variation),
            delta: round(Number(variation.value) - Number(variation.previous_value), decimals),
          }
        : null,
    }
  }
}

interface SourceRow {
  source: string
  device_name: string | null
}

function sourceOf({ source, device_name: deviceName }: SourceRow): MeasureSource {
  return source === 'device'
    ? { source: 'device', deviceName: deviceName ?? '' }
    : { source: 'manual' }
}

function toPoint(row: { value: string; measured_at: Date }): SeriesPoint {
  return { measuredAt: DateTime.fromJSDate(row.measured_at).toUTC(), value: Number(row.value) }
}

/**
 * A computed value at the decimals of its type, without forced zeros.
 */
function round(value: number, decimals: number) {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}
