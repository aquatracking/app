import sharp from 'sharp'
import Photo from '#models/photo'
import { v7 as uuidv7 } from 'uuid'
import { type DateTime } from 'luxon'
import type User from '#models/user'
import db from '@adonisjs/lucid/services/db'
import type Vivarium from '#models/vivarium'
import drive from '@adonisjs/drive/services/main'
import HiddenPhotoException from '#exceptions/hidden_photo_exception'
import InvalidImageException from '#exceptions/invalid_image_exception'
import ImageChangedException from '#exceptions/image_changed_exception'
import ReservedCoverException from '#exceptions/reserved_cover_exception'
import UnreadableImageException from '#exceptions/unreadable_image_exception'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

/**
 * Longest side of a stored photo and side of its thumbnail, in pixels.
 */
const MAX_PHOTO_SIZE = 2560
const THUMBNAIL_SIZE = 480

/**
 * Photos of one batch of the grid.
 */
export const PHOTOS_PER_BATCH = 60

/**
 * Without framing, a photo is shown at its default one.
 */
const NO_FRAMING = {
  framingX: null,
  framingY: null,
  framingHeight: null,
  framingPhotoRatio: null,
}

/**
 * The part of a photo to keep, in fractions of the photo once oriented.
 */
export interface Crop {
  x: number
  y: number
  width: number
  height: number
}

/**
 * The place of a photo in the order of the grid.
 */
export interface PhotoCursor {
  takenOn: string
  id: string
}

/**
 * Photos of the vivariums (docs/features/22-gallery.md). Their files are
 * on the "vivariums" Drive disk, named after them (Photo.imagePath): the
 * content of a photo never changes, so browsers may cache it for good.
 */
export class PhotoService {
  private disk() {
    return drive.use('vivariums')
  }

  /**
   * One batch of the grid, from the most recent photo to the oldest, that
   * of the same day sent last first, with the authors: those after the
   * last photo received, rather than a page number, so that a photo added
   * or deleted meanwhile neither repeats nor skips another one. "next" is
   * where the following batch starts, null after the last one.
   */
  async batch(vivarium: Vivarium, inGallery: boolean, after: PhotoCursor | null) {
    const photos = await this.sorted(vivarium, inGallery)
      .if(after, (query) => query.whereRaw('(taken_on, id) < (?, ?)', [after!.takenOn, after!.id]))
      .preload('author')
      .limit(PHOTOS_PER_BATCH + 1)
    const batch = photos.slice(0, PHOTOS_PER_BATCH)
    const last = batch.at(-1)
    return { photos: batch, next: photos.length > batch.length && last ? cursorOf(last) : null }
  }

  /**
   * The photos next to one in its tab, whether the grid received them or
   * not: "previous" is before it in the grid, thus more recent.
   */
  async neighbours(vivarium: Vivarium, photo: Photo) {
    const { takenOn, id } = cursorOf(photo)
    const [previous, next] = await Promise.all([
      this.sorted(vivarium, photo.inGallery, 'asc')
        .whereRaw('(taken_on, id) > (?, ?)', [takenOn, id])
        .first(),
      this.sorted(vivarium, photo.inGallery)
        .whereRaw('(taken_on, id) < (?, ?)', [takenOn, id])
        .first(),
    ])
    return { previousId: previous?.id ?? null, nextId: next?.id ?? null }
  }

  private sorted(vivarium: Vivarium, inGallery: boolean, direction: 'asc' | 'desc' = 'desc') {
    return Photo.query()
      .where('vivarium_id', vivarium.id)
      .where('in_gallery', inGallery)
      .orderBy('taken_on', direction)
      .orderBy('id', direction)
  }

  /**
   * Whether the vivarium has a photo in its gallery, or a hidden one.
   */
  async has(vivarium: Vivarium, inGallery: boolean) {
    return !!(await this.sorted(vivarium, inGallery).first())
  }

  /**
   * Adds a photo to the gallery, never as the cover. The file is stored as
   * WebP, cropped when asked, its longest side at most 2560 px, without
   * metadata (sharp drops EXIF unless asked to keep it; the orientation is
   * applied before), with its thumbnail. The files are written first, and
   * deleted when the photo is not saved. The caller keeps the source file:
   * the temporary file of an upload is deleted by
   * delete_uploaded_files_middleware.
   *
   * @throws InvalidImageException when the file cannot be decoded, which
   * includes any format other than JPEG, PNG or WebP
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the vivarium was deleted meanwhile
   */
  async add(
    vivarium: Vivarium,
    author: User,
    {
      sourcePath,
      crop,
      ...data
    }: { sourcePath: string; crop: Crop | null; takenOn: DateTime; caption: string | null }
  ) {
    const { image, thumbnail } = await this.encode(sourcePath, crop)
    const photo = new Photo().fill({
      ...data,
      id: uuidv7(),
      vivariumId: vivarium.id,
      authorId: author.id,
      inGallery: true,
      isCover: false,
    })

    try {
      await this.disk().put(photo.imagePath, image)
      await this.disk().put(photo.thumbnailPath, thumbnail)
      await db.transaction(async (trx) => {
        await vivarium.lockUnarchived(trx, 'share')
        await photo.useTransaction(trx).save()
      })
    } catch (error) {
      await this.deleteFiles(photo)
      throw error
    }
    return photo
  }

  private async encode(sourcePath: string, crop: Crop | null) {
    try {
      const source = sharp(sourcePath)
      /**
       * The dimensions once oriented: those of the file are swapped when
       * its EXIF turns it by a quarter.
       */
      const { autoOrient } = await source.metadata()
      const oriented = source.rotate()
      if (crop) {
        oriented.extract(cropArea(crop, autoOrient.width, autoOrient.height))
      }
      const { data: image, info } = await oriented
        .resize(MAX_PHOTO_SIZE, MAX_PHOTO_SIZE, { fit: 'inside', withoutEnlargement: true })
        .webp()
        .toBuffer({ resolveWithObject: true })
      const side = Math.min(THUMBNAIL_SIZE, info.width, info.height)
      const thumbnail = await sharp(image).resize(side, side, { fit: 'cover' }).webp().toBuffer()
      return { image, thumbnail }
    } catch {
      throw new InvalidImageException()
    }
  }

  /**
   * Saves the date and the caption. The author never changes.
   *
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the photo is not one of the vivarium, or no more
   */
  async update(
    vivarium: Vivarium,
    photoId: string,
    data: { takenOn: DateTime; caption: string | null }
  ) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'share')
      const photo = await this.find(vivarium, photoId, trx)
      await photo.merge(data).save()
    })
  }

  /**
   * Hides a photo, or puts it back in the gallery. Hiding the cover leaves
   * the vivarium without one, and putting it back does not restore it.
   *
   * @param mayRemoveCover Whether the user may change the cover
   * (VivariumPolicy.update): the photo may have become the cover meanwhile.
   * @throws ReservedCoverException when they may not and the photo is the cover
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the photo is not one of the vivarium, or no more
   */
  async setInGallery(
    vivarium: Vivarium,
    photoId: string,
    inGallery: boolean,
    { mayRemoveCover }: { mayRemoveCover: boolean }
  ) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      const photo = await this.find(vivarium, photoId, trx)
      if (inGallery) {
        await photo.merge({ inGallery }).save()
        return
      }
      if (photo.isCover && !mayRemoveCover) {
        throw new ReservedCoverException()
      }
      await photo.merge({ inGallery, isCover: false }).save()
    })
  }

  /**
   * Deletes a photo, then its files: a failure leaves orphan files, never
   * a photo without its image. Returns the deleted photo.
   *
   * @param mayRemoveCover Same as "setInGallery".
   * @throws ReservedCoverException when they may not and the photo is the cover
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the photo is not one of the vivarium, or no more
   */
  async delete(
    vivarium: Vivarium,
    photoId: string,
    { mayRemoveCover }: { mayRemoveCover: boolean }
  ) {
    const deleted = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      const photo = await this.find(vivarium, photoId, trx)
      if (photo.isCover && !mayRemoveCover) {
        throw new ReservedCoverException()
      }
      await photo.delete()
      return photo
    })
    await this.deleteFiles(deleted)
    return deleted
  }

  /**
   * Makes a photo of the gallery the cover of its vivarium, instead of the
   * current one, which is cleared first: a vivarium has one cover at most
   * ("photos_cover_unique"). Both keep their framing.
   *
   * @throws HiddenPhotoException when the photo is hidden
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the photo is not one of the vivarium, or no more
   */
  async chooseCover(vivarium: Vivarium, photoId: string) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      const photo = await this.find(vivarium, photoId, trx)
      if (!photo.inGallery) {
        throw new HiddenPhotoException()
      }
      if (!photo.isCover) {
        await this.clearCover(vivarium, trx)
        await photo.merge({ isCover: true }).save()
      }
    })
  }

  /**
   * Goes back to the drawing of the kind of the vivarium. The photo stays
   * in the gallery with its framing.
   *
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the vivarium was deleted meanwhile
   */
  async removeCover(vivarium: Vivarium) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      await this.clearCover(vivarium, trx)
    })
  }

  private async clearCover(vivarium: Vivarium, trx: TransactionClientContract) {
    const cover = await this.coverOf(vivarium, trx)
    await cover?.merge({ isCover: false }).save()
  }

  /**
   * Saves the framing of the cover, or clears it with null
   * (docs/features/21-tank-shape-and-framing.md). The id is that of the
   * photo framed by the user: it is compared, with the vivarium locked,
   * before the file is read, as a deleted photo has no file any more. The
   * file gives the ratio of the photo; clearing does not need it.
   *
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws ImageChangedException when the photo is not the cover, or no more
   * @throws UnreadableImageException when its file is missing or unreadable
   * @throws E_ROW_NOT_FOUND when the vivarium was deleted meanwhile
   */
  async frame(
    vivarium: Vivarium,
    photoId: string,
    frame: { x: number; y: number; height: number } | null
  ) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      const cover = await this.coverOf(vivarium, trx)
      if (cover?.id !== photoId) {
        throw new ImageChangedException()
      }
      const framing = frame && {
        framingX: frame.x,
        framingY: frame.y,
        framingHeight: frame.height,
        framingPhotoRatio: await this.ratioOf(cover),
      }
      await cover.merge(framing ?? NO_FRAMING).save()
    })
  }

  /**
   * Width ÷ height of a stored photo, whose orientation is already
   * applied.
   *
   * @throws UnreadableImageException when its file is missing or unreadable
   */
  private async ratioOf(photo: Photo) {
    try {
      const { width, height } = await sharp(await this.disk().getBytes(photo.imagePath)).metadata()
      return width / height
    } catch {
      throw new UnreadableImageException()
    }
  }

  private find(vivarium: Vivarium, photoId: string, trx: TransactionClientContract) {
    return Photo.query({ client: trx })
      .where('vivarium_id', vivarium.id)
      .where('id', photoId)
      .firstOrFail()
  }

  private coverOf(vivarium: Vivarium, trx: TransactionClientContract) {
    return Photo.query({ client: trx })
      .where('vivarium_id', vivarium.id)
      .where('is_cover', true)
      .first()
  }

  /**
   * The file to serve for a photo: its image, or its thumbnail, whose
   * place the image takes when it is missing, as for the photos older than
   * the gallery. Null when the image is missing too.
   */
  async file(photo: Photo, kind: 'image' | 'thumbnail') {
    const paths = kind === 'thumbnail' ? [photo.thumbnailPath, photo.imagePath] : [photo.imagePath]
    for (const path of paths) {
      if (await this.disk().exists(path)) {
        return this.disk().getStream(path)
      }
    }
    return null
  }

  private async deleteFiles(photo: Photo) {
    await this.disk().delete(photo.imagePath)
    await this.disk().delete(photo.thumbnailPath)
  }

  /**
   * Deletes the files of the photos of vivariums already deleted from the
   * database, with the account of their owner.
   */
  async deleteFilesOf(vivariumIds: string[]) {
    for (const vivariumId of vivariumIds) {
      await this.disk().deleteAll(vivariumId)
    }
  }
}

function cursorOf(photo: Photo): PhotoCursor {
  return { takenOn: photo.takenOn.toISODate()!, id: photo.id }
}

/**
 * The pixels of a crop. Rounding its sides may move it out of the photo by
 * a pixel: it is brought back within.
 */
function cropArea(crop: Crop, photoWidth: number, photoHeight: number) {
  const left = Math.min(Math.round(crop.x * photoWidth), photoWidth - 1)
  const top = Math.min(Math.round(crop.y * photoHeight), photoHeight - 1)
  return {
    left,
    top,
    width: Math.min(Math.max(Math.round(crop.width * photoWidth), 1), photoWidth - left),
    height: Math.min(Math.max(Math.round(crop.height * photoHeight), 1), photoHeight - top),
  }
}
