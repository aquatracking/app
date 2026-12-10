import vine from '@vinejs/vine'
import type { FieldContext, Infer } from '@vinejs/vine/types'
import type { VivariumKind } from '#models/vivarium'
import type { LogCategory } from '#catalog/log_categories'
import { entryFields } from '#validators/log_entry'
import { isLocalDate, localDate } from '#validators/rules/local_date'
import {
  FREQUENCIES,
  MAX_INTERVALS,
  MONTH_WEEKS,
  WEEKDAYS,
  firstOccurrence,
  type Frequency,
  type Recurrence,
} from '#models/recurring_task'

/**
 * Metadata of the recurring task validator: the time zone of the user,
 * the kind of the vivarium and, for an edited task, its category, which
 * cannot change, and its dates, accepted unchanged.
 */
type Meta = {
  timezone: string
  kind: VivariumKind
  edited?: { category: LogCategory; startsOn: string; endsOn: string | null }
}

function frequencyOf(field: FieldContext): Frequency | undefined {
  const frequency = field.parent.frequency
  return FREQUENCIES.find((code) => code === frequency)
}

function isFilled(value: unknown) {
  return value !== undefined && value !== null && value !== ''
}

/**
 * Refuses another category than that of the edited task: its linked
 * entries are of its category.
 */
const unchangedCategory = vine.createRule((value, _, field) => {
  const edited = (field.meta as Meta).edited
  if (edited && value !== edited.category) {
    field.report(
      'The {{ field }} field of a recurring task cannot change',
      'recurringTask.category',
      field
    )
  }
})

/**
 * An interval from 1 to the largest of its frequency: 365 days, 52 weeks
 * or 12 months.
 */
const intervalRange = vine.createRule((value, _, field) => {
  const frequency = frequencyOf(field)
  if (typeof value !== 'number' || !frequency) {
    return
  }
  const max = MAX_INTERVALS[frequency]
  if (value < 1 || value > max) {
    field.report('The {{ field }} field must be between {{ min }} and {{ max }}', 'range', field, {
      min: 1,
      max,
    })
  }
})

/**
 * A field of the recurrence that its form does not have: the days of the
 * week every N days or on a day of the month, the day or the rank of the
 * month every N days or weeks, a day of the month with a rank.
 */
const ownedByForm = vine.createRule((_, name: 'weekdays' | 'monthDay' | 'monthWeek', field) => {
  const frequency = frequencyOf(field)
  if (!frequency) {
    return
  }
  const withRank = isFilled(field.parent.monthWeek)
  const owned =
    name === 'weekdays'
      ? frequency === 'week' || (frequency === 'month' && withRank)
      : frequency === 'month' && (name === 'monthWeek' || !withRank)
  if (!owned) {
    field.report(
      'The {{ field }} field does not apply to this recurrence',
      name === 'monthDay' && frequency === 'month' ? 'recurrence.dayAndRank' : 'recurrence.foreign',
      field
    )
    return
  }
  if (name === 'weekdays' && frequency === 'week' && (field.value as unknown[]).length === 0) {
    field.report('The {{ field }} field must have at least one day', 'required', field)
    return
  }
  if (name === 'weekdays' && frequency === 'month' && (field.value as unknown[]).length !== 1) {
    field.report('The {{ field }} field must have one day', 'recurrence.oneWeekday', field)
  }
})

/**
 * The recurrence as sent, null when one of its fields is invalid: they
 * are refused on their own field.
 */
function sentRecurrence(parent: Record<string, unknown>): Recurrence | null {
  const frequency = FREQUENCIES.find((code) => code === parent.frequency)
  const number = (value: unknown) => (isFilled(value) ? Number(value) : null)
  const interval = number(parent.interval)
  const weekdays = Array.isArray(parent.weekdays) ? parent.weekdays.map(Number) : null
  const monthDay = number(parent.monthDay)
  const monthWeek = number(parent.monthWeek)
  if (
    !frequency ||
    interval === null ||
    !Number.isInteger(interval) ||
    interval < 1 ||
    interval > MAX_INTERVALS[frequency] ||
    (weekdays && weekdays.some((day) => !WEEKDAYS.includes(day as 1)))
  ) {
    return null
  }
  if (frequency === 'day') {
    return { frequency, interval, weekdays: null, monthDay: null, monthWeek: null }
  }
  if (frequency === 'week') {
    return weekdays && weekdays.length > 0
      ? { frequency, interval, weekdays, monthDay: null, monthWeek: null }
      : null
  }
  if (monthWeek !== null) {
    return MONTH_WEEKS.includes(monthWeek as 1) && weekdays?.length === 1 && monthDay === null
      ? { frequency, interval, weekdays, monthDay: null, monthWeek }
      : null
  }
  return monthDay !== null && Number.isInteger(monthDay) && monthDay >= 1 && monthDay <= 31
    ? { frequency, interval, weekdays: null, monthDay, monthWeek: null }
    : null
}

/**
 * The end is never before the start, and the period has at least one
 * date of the recurrence: "every Sunday" from a Wednesday to the Friday
 * is refused.
 */
const periodWithDate = vine.createRule((value, _, field) => {
  const startsOn = field.parent.startsOn
  if (!isLocalDate(value) || !isLocalDate(startsOn)) {
    return
  }
  if (value < startsOn) {
    field.report('The {{ field }} field cannot be before the start', 'periodOrder', field)
    return
  }
  const recurrence = sentRecurrence(field.parent)
  if (recurrence && firstOccurrence(recurrence, { startsOn, endsOn: value }, startsOn) === null) {
    field.report(
      'The {{ field }} field leaves no date of the recurrence',
      'recurrence.noDate',
      field
    )
  }
})

/**
 * The instructions of a recurring task or a planned entry
 * (docs/features/15-routine.md, "Modèle"): optional free text, with the
 * rules of a comment, never copied to the log entry.
 */
export const instructionsField = () => vine.string().trim().minLength(1).maxLength(2000).optional()

const day = (name: 'startsOn' | 'endsOn') =>
  vine
    .string()
    .trim()
    .use(
      localDate({
        timezone: (meta: Meta) => meta.timezone,
        kept: (meta: Meta) => meta.edited?.[name] ?? null,
      })
    )

/**
 * A recurring task, new or edited (docs/features/15-routine.md): its
 * template, the fields of a log entry all optional, its category, which
 * an edited task keeps, and its recurrence: a frequency and an interval,
 * the days of the week of a weekly one, the day of the month or the rank
 * and the day of the week of a monthly one, a start date and an optional
 * end date, today or later when they are new.
 */
export const recurringTaskValidator = vine.withMetaData<Meta>().create({
  ...entryFields(false),
  category: entryFields(false).category.use(unchangedCategory()),
  instructions: instructionsField(),
  frequency: vine.enum(FREQUENCIES),
  interval: vine.number().withoutDecimals().use(intervalRange()),
  weekdays: vine
    .array(vine.number().in([...WEEKDAYS]))
    .distinct()
    .use(ownedByForm('weekdays'))
    .optional()
    .requiredWhen(
      (field) =>
        frequencyOf(field) === 'week' ||
        (frequencyOf(field) === 'month' && isFilled(field.parent.monthWeek))
    ),
  monthDay: vine.number().withoutDecimals().range([1, 31]).use(ownedByForm('monthDay')).optional(),
  monthWeek: vine
    .number()
    .in([...MONTH_WEEKS])
    .use(ownedByForm('monthWeek'))
    .optional()
    .requiredWhen((field) => frequencyOf(field) === 'month' && !isFilled(field.parent.monthDay)),
  startsOn: day('startsOn'),
  endsOn: day('endsOn').use(periodWithDate()).optional(),
})

export type RecurringTaskData = Infer<typeof recurringTaskValidator>
