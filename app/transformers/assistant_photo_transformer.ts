import type Photo from '#models/photo'
import type { I18n } from '@adonisjs/i18n'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * A photo as sent to an assistant (docs/features/23-log-photos.md),
 * without its image: its day, its caption, the name of its author, null
 * once their account is deleted, whether it is in the gallery and the
 * cover, and the entry of the log it is attached to, null without any.
 * "author" and "logEntry" must be preloaded.
 */
export default class AssistantPhotoTransformer extends BaseTransformer<Photo> {
  constructor(
    resource: Photo,
    protected i18n: I18n
  ) {
    super(resource)
  }

  toObject() {
    const { logEntry } = this.resource
    return {
      ...this.pick(this.resource, ['id', 'caption', 'inGallery', 'isCover']),
      takenOn: this.resource.takenOn.toISODate()!,
      authorName: this.resource.author?.displayName ?? null,
      logEntry: logEntry
        ? {
            id: logEntry.id,
            category: {
              code: logEntry.category,
              label: this.i18n.t(`log.categories.${logEntry.category}`),
            },
          }
        : null,
    }
  }
}
