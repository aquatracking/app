import type { I18n } from '@adonisjs/i18n'
import type MeasureType from '#models/measure_type'
import { BaseTransformer } from '@adonisjs/core/transformers'
import MeasureSeriesTransformer from '#transformers/measure_series_transformer'
import type { MeasureSeries } from '#services/measure_series_service'

/**
 * The series of a chart as sent to an assistant
 * (docs/features/08-mcp.md): the same series as the chart, instants in
 * UTC, with its type.
 */
export default class AssistantSeriesTransformer extends BaseTransformer<MeasureSeries> {
  constructor(
    resource: MeasureSeries,
    protected measureType: MeasureType,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    return {
      measureType: {
        code: this.measureType.code,
        label: this.i18n.t(`measure_types.${this.measureType.code}.label`),
        unit: this.measureType.unit,
      },
      series: MeasureSeriesTransformer.transform(this.resource),
    }
  }
}
