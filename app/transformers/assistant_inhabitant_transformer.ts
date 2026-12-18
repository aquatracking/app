import type { I18n } from '@adonisjs/i18n'
import { assistantInstant } from '#mcp/context'
import type Inhabitant from '#models/inhabitant'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * An inhabitant as sent to an assistant (docs/features/17-population.md,
 * "Assistants"): its id, its displayed name and its card, fauna or flora
 * with its label, whether it is counted, its current number (an estimate
 * when it is not counted), the instant of its first entry, whether it is
 * a former inhabitant and the instant of its departure. A planned
 * inhabitant (docs/features/18-planned-inhabitants.md) has no number,
 * no first entry and no departure.
 */
export default class AssistantInhabitantTransformer extends BaseTransformer<Inhabitant> {
  constructor(
    resource: Inhabitant,
    protected timezone: string,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    const { kind, firstAt, departedAt } = this.resource
    const card = {
      ...this.pick(this.resource, ['id', 'displayName', 'species', 'scientificName', 'name']),
      kind: { code: kind, label: this.i18n.t(`population.kinds.${kind}`) },
      counted: this.resource.counted,
    }
    if (this.resource.isPlanned) {
      return { ...card, planned: true }
    }
    return {
      ...card,
      planned: false,
      count: this.resource.currentCount,
      firstAt: firstAt ? assistantInstant(firstAt, this.timezone) : null,
      former: this.resource.isFormer,
      departedAt: departedAt ? assistantInstant(departedAt, this.timezone) : null,
    }
  }
}
