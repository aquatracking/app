import { iso, point } from '#helpers/instants'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { MeasureSeries } from '#services/measure_series_service'
import { NO_TARGET_RANGE, targetStatus } from '#models/tracked_measure'

/**
 * The series, statistics, value axis and target range of a chart. Instants in UTC: the
 * page shows them in the time zone of the user. The last value has its
 * status against the target range (docs/features/10-target-ranges.md).
 */
export default class MeasureSeriesTransformer extends BaseTransformer<MeasureSeries> {
  toObject() {
    const { range, start, end, interval, points, bins, stats, valueAxis, targetRange } =
      this.resource
    return {
      range,
      start: iso(start),
      end: iso(end),
      interval,
      points: points.map(point),
      bins: bins.map((bin) => ({ ...bin, start: iso(bin.start), end: iso(bin.end) })),
      stats: stats && {
        count: stats.count,
        min: stats.min,
        max: stats.max,
        average: stats.average,
        last: {
          ...point(stats.last),
          status: targetStatus(targetRange ?? NO_TARGET_RANGE, stats.last.value),
        },
        largestVariation: stats.largestVariation && {
          from: point(stats.largestVariation.from),
          to: point(stats.largestVariation.to),
          delta: stats.largestVariation.delta,
        },
      },
      valueAxis,
      targetRange,
    }
  }
}
