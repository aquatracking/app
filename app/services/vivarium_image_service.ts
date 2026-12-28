import sharp from 'sharp'
import { basename } from 'node:path'
import { v7 as uuidv7 } from 'uuid'
import Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import drive from '@adonisjs/drive/services/main'
import InvalidImageException from '#exceptions/invalid_image_exception'
import ImageChangedException from '#exceptions/image_changed_exception'
import UnreadableImageException from '#exceptions/unreadable_image_exception'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

/**
 * Longest side of a stored image, in pixels.
 */
const MAX_IMAGE_SIZE = 1600

/**
 * Without framing, an image is shown at its default one.
 */
const NO_FRAMING = {
  framingX: null,
  framingY: null,
  framingHeight: null,
  framingPhotoRatio: null,
}

/**
 * Images of the vivariums, on the "vivariums" Drive disk under
 * "<vivarium_id>/<uuid>.webp" (docs/features/04-vivariums.md). The file
 * name changes with each image, so browsers may cache it for good.
 */
export class VivariumImageService {
  private disk() {
    return drive.use('vivariums')
  }

  /**
   * Stores the image as WebP, its longest side at most 1600 px, without
   * metadata (sharp drops EXIF unless asked to keep it; the orientation
   * is applied before), then deletes the previous image.
   *
   * The previous image is read with the vivarium locked, so that of two
   * simultaneous replacements, the second one deletes the image of the
   * first. A new file whose save fails or is refused (vivarium archived
   * meanwhile) is deleted. The caller keeps the
   * source file: the temporary file of an upload is deleted by
   * delete_uploaded_files_middleware.
   *
   * @throws InvalidImageException when the file cannot be decoded, which
   * includes any format other than JPEG, PNG or WebP
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the vivarium was deleted meanwhile
   */
  async replace(vivarium: Vivarium, sourcePath: string) {
    let contents: Buffer
    try {
      contents = await sharp(sourcePath)
        .rotate()
        .resize(MAX_IMAGE_SIZE, MAX_IMAGE_SIZE, { fit: 'inside', withoutEnlargement: true })
        .webp()
        .toBuffer()
    } catch {
      throw new InvalidImageException()
    }

    const imagePath = `${vivarium.id}/${uuidv7()}.webp`
    await this.disk().put(imagePath, contents)

    let previousPath: string | null
    try {
      previousPath = await this.setImagePath(vivarium, imagePath)
    } catch (error) {
      await this.disk().delete(imagePath)
      throw error
    }
    if (previousPath) {
      await this.disk().delete(previousPath)
    }
  }

  /**
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the vivarium was deleted meanwhile
   */
  async remove(vivarium: Vivarium) {
    const previousPath = await this.setImagePath(vivarium, null)
    if (previousPath) {
      await this.disk().delete(previousPath)
    }
  }

  /**
   * Saves the framing of the image, or clears it with null
   * (docs/features/21-tank-shape-and-framing.md). The file name is that of
   * the image framed by the user: it is compared, with the vivarium
   * locked, before the file is read, as a replaced image has no file any
   * more. The file gives the ratio of the image; clearing does not need it.
   *
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws ImageChangedException when the image was replaced or removed
   * @throws UnreadableImageException when its file is missing or unreadable
   * @throws E_ROW_NOT_FOUND when the vivarium was deleted meanwhile
   */
  async frame(
    vivarium: Vivarium,
    filename: string,
    frame: { x: number; y: number; height: number } | null
  ) {
    await db.transaction(async (trx) => {
      const locked = await this.lock(vivarium, trx)
      if (!locked.imagePath || basename(locked.imagePath) !== filename) {
        throw new ImageChangedException()
      }
      const framing = frame && {
        framingX: frame.x,
        framingY: frame.y,
        framingHeight: frame.height,
        framingPhotoRatio: await this.ratioOf(locked.imagePath),
      }
      await locked.merge(framing ?? NO_FRAMING).save()
    })
  }

  /**
   * Width ÷ height of a stored image, whose orientation is already
   * applied.
   *
   * @throws UnreadableImageException when its file is missing or unreadable
   */
  private async ratioOf(imagePath: string) {
    try {
      const { width, height } = await sharp(await this.disk().getBytes(imagePath)).metadata()
      return width / height
    } catch {
      throw new UnreadableImageException()
    }
  }

  /**
   * Locks the vivarium for writing and returns it as read under the lock,
   * rather than the given instance, which another request may have made
   * stale. Refused when the vivarium was archived after the request was
   * authorized (Vivarium.lockUnarchived).
   *
   * @throws ArchivedVivariumException when it was archived meanwhile
   * @throws E_ROW_NOT_FOUND when it was deleted meanwhile
   */
  private async lock(vivarium: Vivarium, trx: TransactionClientContract) {
    await vivarium.lockUnarchived(trx, 'update')
    return Vivarium.query({ client: trx }).where('id', vivarium.id).firstOrFail()
  }

  /**
   * Saves the path of the image with the vivarium locked, without the
   * framing of the previous one, and returns the previous path.
   *
   * @throws ArchivedVivariumException when it was archived meanwhile
   * @throws E_ROW_NOT_FOUND when it was deleted meanwhile
   */
  private async setImagePath(vivarium: Vivarium, imagePath: string | null) {
    const previousPath = await db.transaction(async (trx) => {
      const locked = await this.lock(vivarium, trx)
      const previous = locked.imagePath
      await locked.merge({ imagePath, ...NO_FRAMING }).save()
      return previous
    })
    vivarium.imagePath = imagePath
    return previousPath
  }

  /**
   * Deletes the image files of vivariums already deleted from the
   * database, with the account of their owner.
   */
  async deleteFilesOf(vivariumIds: string[]) {
    for (const vivariumId of vivariumIds) {
      await this.disk().deleteAll(vivariumId)
    }
  }
}
