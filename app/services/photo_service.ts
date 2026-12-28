import sharp from 'sharp'
import Photo from '#models/photo'
import { v7 as uuidv7 } from 'uuid'
import { DateTime } from 'luxon'
import type User from '#models/user'
import db from '@adonisjs/lucid/services/db'
import LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import drive from '@adonisjs/drive/services/main'
import HiddenPhotoException from '#exceptions/hidden_photo_exception'
import InvalidImageException from '#exceptions/invalid_image_exception'
import FullLogEntryException from '#exceptions/full_log_entry_exception'
import AttachedPhotoException from '#exceptions/attached_photo_exception'
import ImageChangedException from '#exceptions/image_changed_exception'
import ReservedCoverException from '#exceptions/reserved_cover_exception'
import LogEntryNotFoundException from '#exceptions/log_entry_not_found_exception'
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
 * Photos an entry of the log has at most
 * (docs/features/23-log-photos.md).
 */
export const MAX_LOG_ENTRY_PHOTOS = 10

/**
 * For the assistants (docs/features/23-log-photos.md): photos per page,
 * and longest side of the image of one, in pixels.
 */
const PHOTOS_PER_PAGE = 50
const ASSISTANT_PHOTO_SIZE = 1024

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
 * Where a photo is added: in the gallery at a date, or to an entry of the
 * log, whose day it takes, and in the gallery too when asked.
 */
type Placement = { takenOn: DateTime } | { logEntryId: string; inGallery: boolean }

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
   * A page of the photos of the vivarium, those of the gallery and the
   * hidden ones together unless "inGallery" tells which, in the order of
   * the grid, between two days included, with their authors and their
   * entries of the log.
   */
  page(
    vivarium: Vivarium,
    { inGallery, from, to, page }: { inGallery?: boolean; from?: string; to?: string; page: number }
  ) {
    return Photo.query()
      .where('vivarium_id', vivarium.id)
      .if(inGallery !== undefined, (query) => query.where('in_gallery', inGallery!))
      .if(from, (query) => query.where('taken_on', '>=', from!))
      .if(to, (query) => query.where('taken_on', '<=', to!))
      .orderBy('taken_on', 'desc')
      .orderBy('id', 'desc')
      .preload('author')
      .preload('logEntry')
      .paginate(page, PHOTOS_PER_PAGE)
  }

  /**
   * Whether the vivarium has a photo in its gallery, or a hidden one.
   */
  async has(vivarium: Vivarium, inGallery: boolean) {
    return !!(await this.sorted(vivarium, inGallery).first())
  }

  /**
   * Adds a photo to the gallery or to an entry of the log, never as the
   * cover. The photos of an entry share one date, that of the first one:
   * the day of the entry in the time zone of its author. The entry is
   * locked, so that they are counted and dated one after the other
   * (docs/features/23-log-photos.md). The file is stored as
   * WebP, cropped when asked, its longest side at most 2560 px, without
   * metadata (sharp drops EXIF unless asked to keep it; the orientation is
   * applied before), with its thumbnail. The files are written first, and
   * deleted when the photo is not saved. The caller keeps the source file:
   * the temporary file of an upload is deleted by
   * delete_uploaded_files_middleware.
   *
   * @throws InvalidImageException when the file cannot be decoded, which
   * includes any format other than JPEG, PNG or WebP
   * @throws LogEntryNotFoundException when the entry is not one of the
   * vivarium, or no more
   * @throws FullLogEntryException when the entry already has 10 photos
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the vivarium was deleted meanwhile
   */
  async add(
    vivarium: Vivarium,
    author: User,
    {
      sourcePath,
      crop,
      caption,
      ...placement
    }: { sourcePath: string; crop: Crop | null; caption: string | null } & Placement
  ) {
    const { image, thumbnail } = await this.encode(sourcePath, crop)
    const photo = new Photo().fill({
      caption,
      id: uuidv7(),
      vivariumId: vivarium.id,
      authorId: author.id,
      isCover: false,
    })

    try {
      await this.disk().put(photo.imagePath, image)
      await this.disk().put(photo.thumbnailPath, thumbnail)
      await db.transaction(async (trx) => {
        await vivarium.lockUnarchived(trx, 'share')
        photo.merge(
          'logEntryId' in placement
            ? { ...placement, takenOn: await this.dateIn(trx, vivarium, author, placement) }
            : { ...placement, inGallery: true }
        )
        await photo.useTransaction(trx).save()
      })
    } catch (error) {
      await this.deleteFiles(photo)
      throw error
    }
    return photo
  }

  /**
   * The date of a photo added to an entry, which stays locked.
   */
  private async dateIn(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    author: User,
    { logEntryId }: { logEntryId: string }
  ) {
    const entry = await LogEntry.query({ client: trx })
      .where('vivarium_id', vivarium.id)
      .where('id', logEntryId)
      .forUpdate()
      .first()
    if (!entry) {
      throw new LogEntryNotFoundException()
    }
    const photos = await entry.related('photos').query()
    if (photos.length >= MAX_LOG_ENTRY_PHOTOS) {
      throw new FullLogEntryException()
    }
    return photos.at(0)?.takenOn ?? entry.occurredAt.setZone(author.timezone)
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
   * Saves the date and the caption. The author never changes. Without a
   * date, it stays as it is: that of a photo attached to an entry of the
   * log follows the entry, judged with the photo locked, as its entry may
   * be deleted meanwhile.
   *
   * @throws AttachedPhotoException when a date is given to an attached photo
   * @throws ArchivedVivariumException when the vivarium was archived meanwhile
   * @throws E_ROW_NOT_FOUND when the photo is not one of the vivarium, or no more
   */
  async update(
    vivarium: Vivarium,
    photoId: string,
    { takenOn, caption }: { takenOn?: DateTime; caption: string | null }
  ) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'share')
      const photo = await this.find(vivarium, photoId, trx, { lock: true })
      if (takenOn && photo.logEntryId) {
        throw new AttachedPhotoException()
      }
      await photo.merge({ caption, ...(takenOn && { takenOn }) }).save()
    })
  }

  /**
   * Hides a photo, or puts it back in the gallery. Hiding the cover leaves
   * the vivarium without one, and putting it back does not restore it. A
   * photo attached to an entry of the log stays attached. Returns the photo.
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
    return db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      const photo = await this.find(vivarium, photoId, trx)
      if (inGallery) {
        return photo.merge({ inGallery }).save()
      }
      if (photo.isCover && !mayRemoveCover) {
        throw new ReservedCoverException()
      }
      return photo.merge({ inGallery, isCover: false }).save()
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
   * Gives the photos of an entry of the log the day of its new instant, in
   * the transaction that saves it.
   */
  async moveTo(trx: TransactionClientContract, entry: LogEntry, timezone: string) {
    await Photo.query({ client: trx })
      .where('log_entry_id', entry.id)
      .update({
        taken_on: entry.occurredAt.setZone(timezone).toISODate()!,
        updated_at: DateTime.utc().toISO(),
      })
  }

  /**
   * Deletes the photos of an entry of the log that are not in the gallery,
   * in the transaction that deletes it, with the vivarium locked: none is
   * put back in the gallery meanwhile. Returns them: their files are
   * deleted ("deleteFiles") once the transaction is committed.
   */
  async deleteHiddenOf(trx: TransactionClientContract, entry: LogEntry) {
    const hidden = await Photo.query({ client: trx })
      .where('log_entry_id', entry.id)
      .where('in_gallery', false)
      .forUpdate()
    await Photo.query({ client: trx })
      .whereIn(
        'id',
        hidden.map(({ id }) => id)
      )
      .delete()
    return hidden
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

  /**
   * The image of a photo for an assistant: a JPEG file, reduced, without
   * transparency. Made when asked for, never stored.
   *
   * @throws UnreadableImageException when its file is missing or unreadable
   */
  async jpeg(photo: Photo) {
    try {
      return await sharp(await this.disk().getBytes(photo.imagePath))
        .flatten({ background: '#ffffff' })
        .resize(ASSISTANT_PHOTO_SIZE, ASSISTANT_PHOTO_SIZE, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg()
        .toBuffer()
    } catch {
      throw new UnreadableImageException()
    }
  }

  private find(
    vivarium: Vivarium,
    photoId: string,
    trx: TransactionClientContract,
    { lock = false } = {}
  ) {
    return Photo.query({ client: trx })
      .where('vivarium_id', vivarium.id)
      .where('id', photoId)
      .if(lock, (query) => query.forUpdate())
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

  async deleteFiles(photo: Photo) {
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
