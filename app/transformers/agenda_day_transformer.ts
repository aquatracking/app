import type User from '#models/user'
import type { I18n } from '@adonisjs/i18n'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { AgendaDay } from '#services/agenda_service'
import AgendaItemTransformer from '#transformers/agenda_item_transformer'

/**
 * A day of the agenda, "YYYY-MM-DD", with its number of days after today,
 * which tells under which heading it is shown, and its lines in their
 * order (docs/features/15-routine.md).
 */
export default class AgendaDayTransformer extends BaseTransformer<AgendaDay> {
  constructor(
    resource: AgendaDay,
    protected viewer: User,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    return {
      date: this.resource.date,
      offset: this.resource.offset,
      items: this.resource.items.map((item) =>
        new AgendaItemTransformer(item, this.viewer, this.i18n).toObject()
      ),
    }
  }
}
