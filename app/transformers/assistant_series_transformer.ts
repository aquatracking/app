import type { I18n } from '@adonisjs/i18n'
import type MeasureType from '#models/measure_type'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { assistantInstant } from '#mcp/context'
import type { MeasureSeries, SeriesPoint } from '#services/measure_series_service'

/**
 * The series of a chart as sent to an assistant
 * (docs/features/08-mcp.md): its type, and every instant in UTC and in
 * the local time of the user, like the other tools.
 */
export default class AssistantSeriesTransformer extends BaseTransformer<MeasureSeries> {
  constructor(
    resource: MeasureSeries,
    protected measureType: MeasureType,
    protected timezone: string,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    const { range, start, end, interval, points, bins, stats, targetRange } = this.resource
    const instant = (value: Parameters<typeof assistantInstant>[0]) =>
      assistantInstant(value, this.timezone)
    const point = ({ measuredAt, value }: SeriesPoint) => ({
      measuredAt: instant(measuredAt),
      value,
    })
    return {
      measureType: {
        code: this.measureType.code,
        label: this.i18n.t(`measure_types.${this.measureType.code}.label`),
        unit: this.measureType.unit,
      },
      range,
      start: instant(start),
      end: instant(end),
      interval,
      points: points.map(point),
      /**
       * The last interval ends with the range, not with its full length.
       */
      bins: bins.map((bin) => ({
        ...bin,
        start: instant(bin.start),
        end: instant(bin.end > end ? end : bin.end),
      })),
      stats: stats && {
        count: stats.count,
        min: stats.min,
        max: stats.max,
        average: stats.average,
        last: point(stats.last),
        largestVariation: stats.largestVariation && {
          from: point(stats.largestVariation.from),
          to: point(stats.largestVariation.to),
          delta: stats.largestVariation.delta,
        },
      },
      /**
       * Null for a type no longer tracked (docs/features/10-target-ranges.md).
       */
      targetRange,
    }
  }
}
