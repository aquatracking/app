import type { I18n } from '@adonisjs/i18n'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { Tile } from '#services/measure_series_service'
import { assistantInstant } from '#mcp/context'
import type { MeasureTypeCatalog } from '#catalog/measure_types'

/**
 * A tracked measure as sent to an assistant (docs/features/08-mcp.md):
 * the content of its tile, its target range and the status of its last
 * value (docs/features/10-target-ranges.md), its schedule, due date and
 * level (docs/features/14-measure-schedule.md), and the rules of a value
 * of its type.
 */
export default class AssistantTileTransformer extends BaseTransformer<Tile> {
  constructor(
    resource: Tile,
    protected catalog: MeasureTypeCatalog,
    protected timezone: string,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    const {
      measureType,
      last,
      lastSource,
      variation,
      variationPeriod,
      targetRange,
      status,
      schedule,
      dueAt,
      dueStatus,
    } = this.resource
    const definition = this.catalog.find(measureType.code)!
    return {
      code: measureType.code,
      label: this.i18n.t(`measure_types.${measureType.code}.label`),
      unit: measureType.unit,
      decimals: measureType.decimals,
      min: definition.min,
      max: definition.max,
      last: last && {
        value: last.value,
        measuredAt: assistantInstant(last.measuredAt, this.timezone),
        ...lastSource,
      },
      variation,
      variationPeriod,
      ...targetRange,
      status,
      ...schedule,
      dueAt: dueAt && assistantInstant(dueAt, this.timezone),
      dueStatus,
    }
  }
}
