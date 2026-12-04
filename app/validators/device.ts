import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import { MEASURE_TYPES } from '#catalog/measure_types'
import { DEVICE_NAME_MAX_LENGTH } from '#models/device'
import { localDateTime, resolveLocalDateTime } from '#validators/rules/local_date_time'

/**
 * Most measures in one send of a sensor.
 */
export const MAX_MEASURES_PER_SEND = 20

/**
 * Metadata of the name of a sensor: its vivarium and, when renaming, the
 * sensor itself.
 */
type NameMeta = { vivariumId: string; deviceId: string | null }

/**
 * The name of a sensor (docs/features/12-sensors.md): unique on its
 * vivarium, case ignored, disabled sensors included.
 */
export const deviceNameValidator = vine.withMetaData<NameMeta>().create({
  name: vine
    .string()
    .trim()
    .minLength(1)
    .maxLength(DEVICE_NAME_MAX_LENGTH)
    .unique(async (db, value, field) => {
      const meta = field.meta as NameMeta
      const taken = await db
        .from('devices')
        .where('vivarium_id', meta.vivariumId)
        .whereRaw('lower(name) = lower(?)', [value])
        .if(meta.deviceId, (query) => query.whereNot('id', meta.deviceId!))
        .first()
      return !taken
    }),
})

/**
 * A send of a sensor (docs/features/12-sensors.md): 1 to 20 measures,
 * each a code of the catalog, once, and a JSON number. A body that does
 * not match is refused as a whole.
 */
export const deviceSendValidator = vine.create({
  measures: vine
    .array(
      vine.object({
        type: vine.string().in(MEASURE_TYPES.map(({ code }) => code)),
        value: vine.number({ strict: true }),
      })
    )
    .minLength(1)
    .maxLength(MAX_MEASURES_PER_SEND)
    .distinct('type'),
})

/**
 * Metadata of a period of measures of a sensor: the time zone of the user.
 */
type PeriodMeta = { timezone: string }

/**
 * Refuses an end before the start of the period.
 */
const notBeforeFrom = vine.createRule((value, _, field) => {
  const timezone = (field.meta as PeriodMeta).timezone
  const instant = (bound: unknown) =>
    bound instanceof DateTime
      ? bound
      : typeof bound === 'string'
        ? resolveLocalDateTime(bound, timezone, null)
        : null
  const from = instant(field.parent.from)
  const to = instant(value)
  if (from && to && to < from) {
    field.report('The end must not be before the start', 'periodOrder', field)
  }
})

function localPeriodBound(end = false) {
  const bound = vine
    .string()
    .trim()
    .use(localDateTime({ timezone: (meta: PeriodMeta) => meta.timezone, future: true }))
  return (end ? bound.use(notBeforeFrom()) : bound).transform((value, field) => {
    const meta = field.meta as PeriodMeta
    return resolveLocalDateTime(value, meta.timezone, null) as DateTime
  })
}

/**
 * A period of the measures of a sensor to delete
 * (docs/features/12-sensors.md): local start and end, end included, and
 * optionally one type. Same rules of local time as a reading.
 */
export const devicePeriodValidator = vine.withMetaData<PeriodMeta>().create({
  from: localPeriodBound(),
  to: localPeriodBound(true),
  type: vine.string().trim().optional(),
})
