import vine from '@vinejs/vine'
import { MAX_SCHEDULE_DAYS, MIN_SCHEDULE_DAYS, TARGET_BOUNDS } from '#models/tracked_measure'
import type { MeasureTypeDefinition } from '#catalog/measure_types'
import { measureBound, parseMeasureValue } from '#validators/rules/measure_value'

/**
 * Codes of the catalog entries still offered (MeasureTypeCatalog.offered),
 * given by the caller so that they follow the catalog in use.
 */
type Meta = { offeredCodes: string[] }

/**
 * A code absent from the catalog, or retired, is refused here. A type
 * already tracked is refused by TrackedMeasureService.
 */
export const addTrackedMeasureValidator = vine.withMetaData<Meta>().create({
  code: vine.enum((field) => (field.meta as Meta).offeredCodes),
})

/**
 * The ids of all the tracked measures of the vivarium, in their new order.
 */
export const reorderTrackedMeasuresValidator = vine.create({
  ids: vine.array(vine.string().uuid()).maxLength(100),
})

/**
 * Metadata of the target range validator: the catalog entry of the
 * tracked type, whose rules each bound follows.
 */
type TargetRangeMeta = { measureType: MeasureTypeDefinition }

/**
 * Refuses a bound lower than a bound that comes before it
 * (alertMin ≤ targetMin ≤ targetMax ≤ alertMax), reported once, against
 * the nearest one, on this field. Missing bounds and bounds that are not
 * numbers are not compared: the latter are refused on their own field.
 */
const boundOrder = vine.createRule((value, _, field) => {
  if (typeof value !== 'string' || value === '') {
    return
  }
  const bounds = field.parent as Record<string, unknown>
  const index = TARGET_BOUNDS.indexOf(field.name as (typeof TARGET_BOUNDS)[number])
  const number = parseMeasureValue(value)
  for (const lower of TARGET_BOUNDS.slice(0, index).reverse()) {
    const other = bounds[lower]
    const otherNumber =
      typeof other === 'string' && other.trim() !== ''
        ? parseMeasureValue(other.trim())
        : Number.NaN
    if (!Number.isNaN(otherNumber) && !Number.isNaN(number) && number < otherNumber) {
      field.report(
        'The {{ field }} field must be greater than or equal to {{ value }}',
        `boundOrder.${lower}`,
        field,
        { value: String(other).trim() }
      )
      return
    }
  }
})

const bound = () =>
  vine
    .string()
    .trim()
    .use(measureBound({ measureType: (meta: TargetRangeMeta) => meta.measureType }))
    .use(boundOrder())
    .transform((value) => (value ? parseMeasureValue(value) : null))
    .nullable()

/**
 * A duration as entered: digits only, a whole number of days within the
 * limits of a schedule. NaN otherwise ("1,5", "7.0", "abc", "0", "366").
 */
function parseDuration(value: unknown) {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) {
    return Number.NaN
  }
  const days = Number(value.trim())
  return days >= MIN_SCHEDULE_DAYS && days <= MAX_SCHEDULE_DAYS ? days : Number.NaN
}

const durationDays = vine.createRule((value, _, field) => {
  if (Number.isNaN(parseDuration(value))) {
    field.report(
      'The {{ field }} field must be a whole number of days between {{ min }} and {{ max }}',
      'durationDays',
      field,
      { min: MIN_SCHEDULE_DAYS, max: MAX_SCHEDULE_DAYS }
    )
  }
})

/**
 * Refuses, on "staleAfterDays", a "measureEveryDays" greater than it. A
 * "measureEveryDays" that is not a duration is not compared: it is
 * refused on its own field.
 */
const scheduleOrder = vine.createRule((value, _, field) => {
  const measureEveryDays = parseDuration((field.parent as Record<string, unknown>).measureEveryDays)
  if (measureEveryDays > parseDuration(value)) {
    field.report(
      'The {{ field }} field must be greater than or equal to {{ value }}',
      'scheduleOrder',
      field,
      { value: measureEveryDays }
    )
  }
})

const duration = () => vine.string().trim().use(durationDays())

/**
 * The transformation also receives a missing duration.
 */
const toDays = (value: string | null) => (value ? Number(value) : null)

/**
 * The target range, the alert limits and the schedule of a tracked
 * measure (docs/features/10-target-ranges.md,
 * docs/features/14-measure-schedule.md): four bounds, each a number of
 * the type or null for a missing bound, with a comma or a point, and two
 * durations, each a whole number of days or null for none. The six
 * fields are always sent: a request without one of them is refused.
 */
export const rangesAndScheduleValidator = vine.withMetaData<TargetRangeMeta>().create({
  alertMin: bound(),
  targetMin: bound(),
  targetMax: bound(),
  alertMax: bound(),
  measureEveryDays: duration().transform(toDays).nullable(),
  staleAfterDays: duration().use(scheduleOrder()).transform(toDays).nullable(),
})
