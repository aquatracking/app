import User from '#models/user'
import LogEntry from '#models/log_entry'
import { PhotoSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { belongsTo } from '@adonisjs/lucid/orm'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

/**
 * A photo of a vivarium (docs/CONTEXT.md, "Photo",
 * docs/features/22-gallery.md), in its gallery or hidden. One at most is
 * its cover. It may be attached to an entry of the log
 * (docs/features/23-log-photos.md).
 */
export default class Photo extends compose(PhotoSchema, withUuidV7) {
  /**
   * The user who sent it, null once their account is deleted
   * (docs/CONTEXT.md, "Auteur").
   */
  @belongsTo(() => User, { foreignKey: 'authorId' })
  declare author: BelongsTo<typeof User>

  @belongsTo(() => LogEntry)
  declare logEntry: BelongsTo<typeof LogEntry>

  /**
   * Its files on the "vivariums" Drive disk, named after it.
   */
  get imagePath() {
    return `${this.vivariumId}/${this.id}.webp`
  }

  get thumbnailPath() {
    return `${this.vivariumId}/${this.id}-thumbnail.webp`
  }

  /**
   * Its framing as saved, null without any: the center of the frame and
   * its height, in fractions of the photo, and the ratio of the photo
   * (width ÷ height). The page computes the frame it shows
   * (docs/features/21-tank-shape-and-framing.md).
   */
  get framing() {
    const { framingX, framingY, framingHeight, framingPhotoRatio } = this
    if (
      framingX === null ||
      framingY === null ||
      framingHeight === null ||
      framingPhotoRatio === null
    ) {
      return null
    }
    return { x: framingX, y: framingY, height: framingHeight, photoRatio: framingPhotoRatio }
  }
}
