import { iso, point } from '#helpers/instants'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { MeasureSeries } from '#services/measure_series_service'

/**
 * The series, statistics, value axis and target range of a chart. Instants in UTC: the
 * page shows them in the time zone of the user. The status is that of
 * the last value of the type, whatever the range
 * (docs/features/10-target-ranges.md), as is the level of the tracked
 * measure (docs/features/14-measure-schedule.md). The last value of the statistics
 * names its sensor (docs/features/12-sensors.md).
 */
export default class MeasureSeriesTransformer extends BaseTransformer<MeasureSeries> {
  toObject() {
    const {
      range,
      start,
      end,
      interval,
      points,
      bins,
      stats,
      valueAxis,
      targetRange,
      status,
      dueStatus,
    } = this.resource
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
        last: point(stats.last),
        lastSource: stats.lastSource,
        largestVariation: stats.largestVariation && {
          from: point(stats.largestVariation.from),
          to: point(stats.largestVariation.to),
          delta: stats.largestVariation.delta,
        },
      },
      valueAxis,
      targetRange,
      status,
      dueStatus,
    }
  }
}
