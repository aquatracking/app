import { iso, point } from '#helpers/instants'
import { BaseTransformer } from '@adonisjs/core/transformers'
import MeasureTypeTransformer from '#transformers/measure_type_transformer'
import type { Tile } from '#services/measure_series_service'

/**
 * A tile of the dashboard. Instants in UTC, values as numbers: shown
 * without forced trailing zeros. The sparkline carries the bounds of the
 * 30d range, its time axis, and those of its value axis. The status of
 * the last value is shown as a badge (docs/features/10-target-ranges.md),
 * with the target range, drawn as a band behind the sparkline,
 * the level of the tracked measure as a mark beside it
 * (docs/features/14-measure-schedule.md).
 */
export default class TileTransformer extends BaseTransformer<Tile> {
  toObject() {
    const {
      measureType,
      targetRange,
      status,
      dueStatus,
      last,
      lastSource,
      variation,
      variationPeriod,
      sparkline,
    } = this.resource
    return {
      measureType: MeasureTypeTransformer.transform(measureType).useVariant('withDecimals'),
      targetRange,
      status,
      dueStatus,
      last: last && point(last),
      lastSource,
      variation,
      variationPeriod,
      sparkline: {
        start: iso(sparkline.start),
        end: iso(sparkline.end),
        points: sparkline.points.map(point),
        valueAxis: sparkline.valueAxis,
      },
    }
  }
}
