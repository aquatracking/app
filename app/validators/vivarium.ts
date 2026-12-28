import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import type { FieldContext } from '@vinejs/vine/types'
import {
  CLIMATES,
  VIVARIUM_KINDS,
  WATER_TYPES,
  hasClimate,
  hasWaterType,
  type VivariumKind,
} from '#models/vivarium'
import { imageFormat } from '#validators/rules/image_format'

/**
 * Metadata of the vivarium validators: the time zone of the user, whose
 * local date is "today", and on update the kind of the vivarium, which
 * cannot change, its stored set-up date ("YYYY-MM-DD") and the local date
 * of its oldest measure or log entry, with its label in the language of
 * the user (none without any).
 */
type Meta = {
  timezone: string
  kind?: VivariumKind
  startedOn?: string
  firstRecorded?: { date: string; label: string } | null
}

/**
 * Kind of the vivarium being validated: the submitted one on creation,
 * the stored one on update.
 */
function kindOf(field: FieldContext): VivariumKind {
  return (field.meta as Meta).kind ?? field.parent.kind
}

/**
 * Refuses a water type or a climate that the kind of vivarium does not
 * have ("vivariums_profile_check"): a terrarium with a water type, an
 * aquarium with a climate.
 */
const allowedByKind = vine.createRule((_, allowed: (kind: VivariumKind) => boolean, field) => {
  if (!allowed(kindOf(field))) {
    field.report('The {{ field }} field is not allowed for this kind', 'allowedByKind', field)
  }
})

/**
 * Whether the submitted set-up date is the stored one, on update. The
 * value is a Luxon date (start/validator.ts), at midnight in the zone of
 * the process, where VineJS parses it.
 */
function isStoredStartedOn(field: FieldContext) {
  const { startedOn } = field.meta as Meta
  return !!startedOn && DateTime.isDateTime(field.value) && field.value.toISODate() === startedOn
}

/**
 * Refuses moving the set-up date after the local date of the oldest
 * measure or log entry: none is before the set-up
 * (docs/features/06-measures.md, docs/features/13-log.md). An unchanged
 * date is accepted: that local date moves back a day when the user
 * changes time zone.
 */
const notAfterFirstRecorded = vine.createRule((value, _, field) => {
  const { firstRecorded } = field.meta as Meta
  if (!DateTime.isDateTime(value) || !firstRecorded || isStoredStartedOn(field)) {
    return
  }
  if (value.toISODate()! > firstRecorded.date) {
    field.report(
      'The {{ field }} field cannot be after the first measure or log entry',
      'notAfterFirstRecorded',
      field,
      { date: firstRecorded.label }
    )
  }
})

const dimension = () => vine.number().withoutDecimals().range([1, 1000]).nullable()

/**
 * Fields of the form shared by creation and update. The kind is only
 * submitted on creation.
 */
const fields = {
  name: vine.string().trim().minLength(1).maxLength(100),
  description: vine.string().trim().maxLength(2000).nullable(),
  waterType: vine
    .enum(WATER_TYPES)
    .optional()
    .requiredWhen((field) => hasWaterType(kindOf(field)))
    .use(allowedByKind(hasWaterType)),
  climate: vine
    .enum(CLIMATES)
    .optional()
    .requiredWhen((field) => hasClimate(kindOf(field)))
    .use(allowedByKind(hasClimate)),
  lengthCm: dimension(),
  widthCm: dimension(),
  heightCm: dimension(),
  volumeLiters: vine.number().positive().decimal([0, 1]).max(999999.9).nullable(),
  /**
   * Not after today, in the time zone of the user. An unchanged date is
   * accepted: after a change of time zone, it can be tomorrow there.
   */
  startedOn: vine
    .date({ formats: ['YYYY-MM-DD'] })
    .beforeOrEqual((field) => {
      const { timezone, startedOn } = field.meta as Meta
      const today = DateTime.now().setZone(timezone).toISODate()!
      return isStoredStartedOn(field) && startedOn! > today ? startedOn! : today
    })
    .use(notAfterFirstRecorded()),
}

export const createVivariumValidator = vine.withMetaData<Meta>().create({
  kind: vine.enum(VIVARIUM_KINDS),
  ...fields,
})

/**
 * The kind cannot change: it is not part of the validator, so a
 * submitted kind is dropped. The set-up date cannot move after the oldest
 * measure or log entry.
 */
export const updateVivariumValidator = vine
  .withMetaData<
    Meta & { kind: VivariumKind; startedOn: string; firstRecorded: Meta['firstRecorded'] }
  >()
  .create(fields)

/**
 * JPEG, PNG or WebP image of 15 MB at most (docs/features/04-vivariums.md).
 */
export const updateVivariumImageValidator = vine.create({
  image: vine.file({ size: '15mb', extnames: ['jpg', 'jpeg', 'png', 'webp'] }).use(imageFormat()),
})

/**
 * Requires a value of the framing as soon as another one is given: only
 * all of them, or none, make sense ("vivariums_framing_check").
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
 * Framing of the image (docs/features/21-tank-shape-and-framing.md): the
 * center of the frame and its height, in fractions of the image, or null
 * for all three to clear it.
 */
export const updateVivariumFramingValidator = vine.create({
  x: vine.number().range([0, 1]).use(requiredWithFraming()).nullable(),
  y: vine.number().range([0, 1]).use(requiredWithFraming()).nullable(),
  height: vine.number().positive().max(1).use(requiredWithFraming()).nullable(),
})
