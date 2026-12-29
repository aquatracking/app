import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import type { FieldContext } from '@vinejs/vine/types'
import { imageFormat } from '#validators/rules/image_format'

/**
 * Metadata of the photo validators: the time zone of the user, whose local
 * date is "today", and on update the stored date ("YYYY-MM-DD").
 */
type Meta = { timezone: string; takenOn?: string }

/**
 * Whether the photo is added to an entry of the log
 * (docs/features/23-log-photos.md).
 */
function hasLogEntry(field: FieldContext) {
  return (field.parent.logEntryId ?? null) !== null
}

/**
 * A photo of an entry takes its date from it.
 */
const withoutLogEntry = vine.createRule((_, __, field) => {
  if (hasLogEntry(field)) {
    field.report('The {{ field }} field is that of the log entry', 'withoutLogEntry', field)
  }
})

/**
 * Only a photo of an entry may be kept out of the gallery.
 */
const withLogEntry = vine.createRule((_, __, field) => {
  if (!hasLogEntry(field)) {
    field.report('The {{ field }} field needs a log entry', 'withLogEntry', field)
  }
})

/**
 * The date and the caption (docs/features/22-gallery.md).
 */
const fields = {
  /**
   * Not after today, in the time zone of the user. An unchanged date is
   * accepted: after a change of time zone, it can be tomorrow there. The
   * value is a Luxon date (start/validator.ts).
   */
  takenOn: vine.date({ formats: ['YYYY-MM-DD'] }).beforeOrEqual((field) => {
    const { timezone, takenOn } = field.meta as Meta
    const today = DateTime.now().setZone(timezone).toISODate()!
    const unchanged =
      DateTime.isDateTime(field.value) && field.value.toISODate() === takenOn && takenOn
    return unchanged && unchanged > today ? unchanged : today
  }),
  caption: vine.string().trim().maxLength(500).nullable(),
}

/**
 * Smallest side of a crop, in fractions of the photo.
 */
const MIN_CROP = 0.1

/**
 * What the sum of two fractions may exceed 1 by, as they are rounded.
 */
const TOLERANCE = 1e-6

const CROP_FIELDS = ['cropX', 'cropY', 'cropWidth', 'cropHeight'] as const

/**
 * The four values of a crop are given, or none.
 */
function hasCrop(field: FieldContext) {
  return CROP_FIELDS.some((name) => (field.parent[name] ?? null) !== null)
}

/**
 * Refuses a side that goes out of the photo from its start, the field
 * named.
 */
const withinPhoto = vine.createRule((value, start: 'cropX' | 'cropY', field) => {
  if (typeof value === 'number' && Number(field.parent[start]) + value > 1 + TOLERANCE) {
    field.report('The {{ field }} field goes out of the photo', 'withinPhoto', field)
  }
})

const cropStart = () => vine.number().range([0, 1]).optional().requiredWhen(hasCrop)
const cropSide = (start: 'cropX' | 'cropY') =>
  vine.number().range([MIN_CROP, 1]).use(withinPhoto(start)).optional().requiredWhen(hasCrop)

/**
 * A photo to add: a JPEG, PNG or WebP image of 15 MB at most
 * (docs/features/22-gallery.md), and the part of it to keep, in
 * fractions of the photo once oriented. With an entry of the log
 * (docs/features/23-log-photos.md), it takes its date, and may be put in
 * the gallery too.
 */
export const createPhotoValidator = vine.withMetaData<Meta>().create({
  image: vine.file({ size: '15mb', extnames: ['jpg', 'jpeg', 'png', 'webp'] }).use(imageFormat()),
  takenOn: fields.takenOn
    .clone()
    .use(withoutLogEntry())
    .optional()
    .requiredWhen((field) => !hasLogEntry(field)),
  caption: fields.caption.clone().optional(),
  logEntryId: vine.string().uuid().optional(),
  inGallery: vine.boolean().use(withLogEntry()).optional(),
  cropX: cropStart(),
  cropY: cropStart(),
  cropWidth: cropSide('cropX'),
  cropHeight: cropSide('cropY'),
})

/**
 * Without a date, it does not change; PhotoService refuses one for a photo
 * of an entry of the log. The caption is always sent, null without any: a
 * body that is not read is refused rather than taken for an empty one.
 */
export const updatePhotoValidator = vine
  .withMetaData<Meta & { takenOn: string }>()
  .create({ ...fields, takenOn: fields.takenOn.clone().optional() })

export const updatePhotoGalleryValidator = vine.create({ inGallery: vine.boolean() })

export const updateVivariumCoverValidator = vine.create({ photoId: vine.string().uuid() })

/**
 * Requires a value of the framing as soon as another one is given: only
 * all of them, or none, make sense ("photos_framing_check").
 */
const requiredWithFraming = vine.createRule(
  (value, _, field) => {
    const { x, y, height } = field.parent
    if (value === null && [x, y, height].some((other) => other !== null && other !== undefined)) {
      field.report('The {{ field }} field must be defined', 'required', field)
    }
  },
  { implicit: true }
)

/**
 * Framing of the cover (docs/features/21-tank-shape-and-framing.md): the
 * center of the frame and its height, in fractions of the photo, or null
 * for all three to clear it.
 */
export const updatePhotoFramingValidator = vine.create({
  x: vine.number().range([0, 1]).use(requiredWithFraming()).nullable(),
  y: vine.number().range([0, 1]).use(requiredWithFraming()).nullable(),
  height: vine.number().positive().max(1).use(requiredWithFraming()).nullable(),
})
