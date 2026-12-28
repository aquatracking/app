import sharp from 'sharp'
import Photo from '#models/photo'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import drive from '@adonisjs/drive/services/main'
import type { ApiClient } from '@japa/api-client'
import type { ModelAttributes } from '@adonisjs/lucid/types/model'
import { PhotoFactory } from '#database/factories/photo_factory'

/**
 * A framing as stored, of a photo half as wide again as high.
 */
export const FRAMING = {
  framingX: 0.4,
  framingY: 0.6,
  framingHeight: 0.5,
  framingPhotoRatio: 1.5,
}

/**
 * A plain WebP image, of the ratio of FRAMING by default.
 */
export function webp(width = 300, height = 200) {
  return sharp({ create: { width, height, channels: 3, background: '#2a9df4' } })
    .webp()
    .toBuffer()
}

/**
 * A JPEG photo of 3000 × 2000 px, with EXIF data and an orientation
 * that turns it to portrait (6: rotate 90° clockwise).
 */
export function jpeg() {
  return sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#2a9df4' } })
    .jpeg()
    .withMetadata({ orientation: 6, exif: { IFD0: { Copyright: 'Ada Lovelace' } } })
    .toBuffer()
}

/**
 * An SVG of more than 4100 bytes, which sharp would decode if allowed.
 */
export function largeSvg() {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">` +
      `<!-- ${'padding '.repeat(600)} -->` +
      `<rect width="200" height="200" fill="#2a9df4"/></svg>`
  )
}

/**
 * A photo of the vivarium without its files, in the gallery by default.
 */
export function storePhoto(
  vivarium: Vivarium,
  attributes: Partial<ModelAttributes<Photo>> = {}
): Promise<Photo> {
  return PhotoFactory.merge({ vivariumId: vivarium.id, ...attributes }).create()
}

export function storeCover(vivarium: Vivarium, attributes: Partial<ModelAttributes<Photo>> = {}) {
  return storePhoto(vivarium, { isCover: true, ...attributes })
}

/**
 * Writes the two files of a photo.
 */
export async function writeFiles(photo: Photo) {
  await drive.use('vivariums').put(photo.imagePath, await webp())
  await drive.use('vivariums').put(photo.thumbnailPath, await webp(200, 200))
  return photo
}

/**
 * Paths of the files of a vivarium on the disk, sorted.
 */
export async function filesOf(vivarium: Vivarium) {
  const list = await drive.use('vivariums').listAll(vivarium.id)
  return [...list.objects].map((object) => (object.isFile ? object.key : object.prefix)).sort()
}

export function photosOf(vivarium: Vivarium) {
  return Photo.query().where('vivarium_id', vivarium.id).orderBy('id')
}

/**
 * Sends a photo as the "Add photos" window does, dated of 2026-01-15 by
 * default, or as the windows of the log do with a "logEntryId": without
 * date, its entry gives it.
 */
export function sendPhoto(
  client: ApiClient,
  user: User,
  vivarium: { id: string },
  contents: Buffer,
  {
    filename = 'photo.jpg',
    ...fields
  }: { filename?: string } & Record<string, string | number> = {}
) {
  return client
    .post(`/vivariums/${vivarium.id}/photos`)
    .accept('json')
    .fields({ ...(!('logEntryId' in fields) && { takenOn: '2026-01-15' }), ...fields })
    .file('image', contents, { filename })
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

/**
 * Changes a photo or the cover from the page of the photos. "path" follows
 * the address of the vivarium.
 */
export function changePhoto(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  method: 'put' | 'delete',
  path: string,
  body: Record<string, unknown> = {}
) {
  return client[method](`/vivariums/${vivarium.id}${path}`)
    .withInertia()
    .header('referer', `/vivariums/${vivarium.id}/photos`)
    .json(body)
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}
