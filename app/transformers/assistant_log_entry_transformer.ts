import type { I18n } from '@adonisjs/i18n'
import type LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import { assistantInstant } from '#mcp/context'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { LOG_FIELDS, findLogCategory } from '#catalog/log_categories'
import { populationOf } from '#transformers/log_entry_transformer'

/**
 * An entry of the log as sent to an assistant (docs/features/13-log.md):
 * its id, its category, its instant in UTC and in local time, the fields
 * of its category, the share of a water change when it can be computed,
 * its comment and the name of its author, always, null once their account
 * is deleted. "author" must be preloaded. An "inhabitants" entry also has
 * the displayed name of its inhabitant, the number after it and the
 * difference of a count (docs/features/17-population.md): "inhabitant"
 * must be preloaded, and the counts read by InhabitantService. "photos",
 * without their images (docs/features/23-log-photos.md), must be preloaded.
 */
export default class AssistantLogEntryTransformer extends BaseTransformer<LogEntry> {
  constructor(
    resource: LogEntry,
    protected vivarium: Vivarium,
    protected timezone: string,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    const { category } = this.resource
    const own = findLogCategory(category)!.fields
    const percent = this.resource.waterChangePercent(this.vivarium.volumeLiters)
    return {
      id: this.resource.id,
      category: { code: category, label: this.i18n.t(`log.categories.${category}`) },
      occurredAt: assistantInstant(this.resource.occurredAt, this.timezone),
      ...this.pick(
        this.resource,
        LOG_FIELDS.filter((field) => field in own)
      ),
      ...(percent === null ? {} : { waterChangePercent: percent }),
      ...(category === 'inhabitants' && {
        inhabitantName: this.resource.inhabitant?.displayName ?? null,
        ...populationOf(this.resource),
      }),
      comment: this.resource.comment,
      authorName: this.resource.author?.displayName ?? null,
      photos: this.resource.photos.map(({ id, caption, inGallery }) => ({
        id,
        caption,
        inGallery,
      })),
    }
  }
}
