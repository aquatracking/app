import type User from '#models/user'
import type Photo from '#models/photo'
import type Vivarium from '#models/vivarium'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { urlFor } from '@adonisjs/core/services/url_builder'

/**
 * A photo in the grid and in full screen (docs/features/22-gallery.md).
 * "author" must be preloaded.
 */
export default class PhotoTransformer extends BaseTransformer<Photo> {
  /**
   * @param viewer The signed-in user, whose photos need no author.
   * @param vivarium The vivarium of the photo, with its number of members
   * ("$extras.membersCount", scope "withSharing").
   */
  constructor(
    resource: Photo,
    protected viewer: User,
    protected vivarium: Vivarium
  ) {
    super(resource)
  }

  /**
   * "takenOn" is a day, without time zone. "author" is null when it is not
   * shown: on a vivarium without member, the photos of the viewer. Its
   * name is null once the account is deleted. The files are served by
   * routes protected by VivariumPolicy.
   */
  toObject() {
    const { id, authorId, vivariumId } = this.resource
    const shared = Number(this.vivarium.$extras.membersCount) > 0
    return {
      ...this.pick(this.resource, ['id', 'caption', 'inGallery', 'isCover', 'framing']),
      takenOn: this.resource.takenOn.toISODate()!,
      imageUrl: urlFor('photo_files.show', { id: vivariumId, photoId: id }),
      thumbnailUrl: urlFor('photo_files.thumbnail', { id: vivariumId, photoId: id }),
      author:
        shared || authorId !== this.viewer.id
          ? { name: this.resource.author?.displayName ?? null }
          : null,
    }
  }

  /**
   * The photo open in Photos, with the entry of the log it is attached to,
   * null without any (docs/features/23-log-photos.md): its category and its
   * day in the time zone of the viewer. "logEntry" must be preloaded.
   */
  withLogEntry() {
    const { logEntry } = this.resource
    return {
      ...this.toObject(),
      logEntry: logEntry
        ? {
            ...this.pick(logEntry, ['id', 'category']),
            date: logEntry.occurredAt.setZone(this.viewer.timezone).toISODate()!,
          }
        : null,
    }
  }
}
