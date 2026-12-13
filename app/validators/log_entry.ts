import vine from '@vinejs/vine'
import type { DateTime } from 'luxon'
import type { FieldContext, Infer } from '@vinejs/vine/types'
import type { VivariumKind } from '#models/vivarium'
import {
  DOSE_MAX,
  DOSE_UNITS,
  LOG_CATEGORIES,
  MOVEMENTS,
  QUANTITY_DECIMALS,
  QUANTITY_MAX,
  VOLUME_MAX,
  findLogCategory,
  minQuantity,
  type LogField,
  type Movement,
} from '#catalog/log_categories'
import { quantity } from '#validators/rules/quantity'
import { parseMeasureValue } from '#validators/rules/measure_value'
import { localDateTime, resolveLocalDateTime } from '#validators/rules/local_date_time'

/**
 * Metadata of the log entry validator: the time zone of the user, the
 * kind and the set-up date ("YYYY-MM-DD") of the vivarium, and the
 * instant of the edited entry (null for a new one), with its category and
 * its inhabitant, which do not change between "inhabitants" and another
 * category (docs/features/17-population.md).
 */
type Meta = {
  timezone: string
  kind: VivariumKind
  startedOn: string
  editedOccurredAt: DateTime | null
  editedEntry?: { category: string; inhabitantId: string | null }
}

/**
 * The definition of the category sent with the field, undefined when it
 * is unknown: the category field then reports it.
 */
function categoryOf(field: FieldContext) {
  return findLogCategory(field.parent.category)
}

/**
 * Refuses a category that does not apply to the kind of the vivarium: no
 * water change nor top-off in a terrarium.
 */
const allowedForKind = vine.createRule((value, _, field) => {
  const category = findLogCategory(value)
  if (category && !category.kinds.includes((field.meta as { kind: VivariumKind }).kind)) {
    field.report(
      'The {{ field }} field does not apply to this kind of vivarium',
      'logCategory.kind',
      field
    )
  }
})

/**
 * Refuses a field of another category than the one sent, when filled.
 */
const ownedByCategory = vine.createRule((_, name: LogField, field) => {
  const category = categoryOf(field)
  if (category && !(name in category.fields)) {
    field.report('The {{ field }} field does not apply to this category', 'logField.foreign', field)
  }
})

const requiredByCategory = (name: LogField) => (field: FieldContext) =>
  categoryOf(field)?.fields[name] === 'required'

/**
 * A field required once another one of its category is filled: the dose
 * and its unit. In another category, the filled one is refused alone.
 */
const requiredWith = (name: LogField, other: LogField) => (field: FieldContext) => {
  const value = field.parent[other]
  return (
    name in (categoryOf(field)?.fields ?? {}) &&
    value !== null &&
    value !== undefined &&
    value !== ''
  )
}

/**
 * The quantity of a movement (docs/features/17-population.md): a whole
 * number from 1 to 99,999, from 0 for a count, and only with a movement.
 */
const quantityRange = vine.createRule((value, _, field) => {
  const movement = MOVEMENTS.find((code) => code === field.parent.movement)
  if (field.parent.movement === undefined || field.parent.movement === null) {
    field.report('The {{ field }} field needs a movement', 'quantity.withoutMovement', field)
    return
  }
  if (!movement || typeof value !== 'number') {
    return
  }
  const min = minQuantity(movement)
  if (value < min || value > QUANTITY_MAX) {
    field.report('The {{ field }} field must be between {{ min }} and {{ max }}', 'range', field, {
      min,
      max: QUANTITY_MAX,
    })
  }
})

/**
 * Movements whose entry always has a quantity: an arrival and a count.
 */
const WITH_QUANTITY: readonly Movement[] = ['arrival', 'census']

/**
 * A volume or a dose, entered as text like the values of a reading.
 */
const quantityField = (name: LogField, max: number) =>
  vine
    .string()
    .trim()
    .use(ownedByCategory(name))
    .use(quantity({ max, decimals: QUANTITY_DECIMALS }))
    .transform((value) => parseMeasureValue(value))

/**
 * A product name or a task: free text, kept as entered.
 */
const nameField = (name: LogField) =>
  vine.string().trim().use(ownedByCategory(name)).minLength(1).maxLength(100)

/**
 * Refuses to turn an "inhabitants" entry into another category, or
 * another entry into an "inhabitants" one: its meaning depends on the
 * inhabitant it counts (ADR 0015).
 */
const inhabitantsKept = vine.createRule((value, _, field) => {
  const edited = (field.meta as Meta).editedEntry
  if (edited && (edited.category === 'inhabitants') !== (value === 'inhabitants')) {
    field.report(
      'The {{ field }} field cannot change to or from inhabitants',
      'logCategory.inhabitants',
      field
    )
  }
})

/**
 * Refuses another inhabitant than that of the edited entry.
 */
const sameInhabitant = vine.createRule((value, _, field) => {
  const edited = (field.meta as Meta).editedEntry
  if (edited?.inhabitantId && value !== edited.inhabitantId) {
    field.report('The {{ field }} field of an entry cannot change', 'inhabitant.fixed', field)
  }
})

/**
 * The fields of a category and the comment, with the rules of the log
 * (docs/features/13-log.md): a field of another category is refused when
 * filled, an empty field is absent, a dose goes with its unit, and the
 * comment of a note is required. "required" adds the fields a category
 * requires: an entry has them, a template may not
 * (docs/features/15-routine.md).
 */
export function entryFields(required: boolean) {
  const byCategory = (name: LogField) => (field: FieldContext) =>
    required && requiredByCategory(name)(field)
  return {
    category: vine.enum(LOG_CATEGORIES).use(allowedForKind()).use(inhabitantsKept()),
    volumeLiters: quantityField('volumeLiters', VOLUME_MAX)
      .optional()
      .requiredWhen(byCategory('volumeLiters')),
    productName: nameField('productName').optional().requiredWhen(byCategory('productName')),
    /**
     * Dose and unit go together: both or none.
     */
    dose: quantityField('dose', DOSE_MAX).optional().requiredWhen(requiredWith('dose', 'doseUnit')),
    doseUnit: vine
      .enum(DOSE_UNITS)
      .use(ownedByCategory('doseUnit'))
      .optional()
      .requiredWhen(requiredWith('doseUnit', 'dose')),
    task: nameField('task').optional().requiredWhen(byCategory('task')),
    /**
     * The inhabitant and its movement (docs/features/17-population.md):
     * InhabitantService checks under lock that it is one of the vivarium,
     * and what depends on it.
     */
    inhabitantId: vine
      .string()
      .uuid()
      .use(ownedByCategory('inhabitantId'))
      .use(sameInhabitant())
      .optional()
      .requiredWhen(byCategory('inhabitantId')),
    movement: vine
      .enum(MOVEMENTS)
      .use(ownedByCategory('movement'))
      .optional()
      .requiredWhen(byCategory('movement')),
    quantity: vine
      .number()
      .withoutDecimals()
      .use(ownedByCategory('quantity'))
      .use(quantityRange())
      .optional()
      .requiredWhen(
        (field) =>
          required &&
          categoryOf(field)?.code === 'inhabitants' &&
          WITH_QUANTITY.includes(field.parent.movement)
      ),
    comment: vine
      .string()
      .trim()
      .minLength(1)
      .maxLength(2000)
      .optional()
      .requiredWhen((field) => categoryOf(field)?.comment === 'required'),
  }
}

/**
 * Refuses a planned entry chosen when an entry is edited, which only
 * completes a recurring task, and a planned entry chosen with a recurring
 * task (docs/features/15-routine.md).
 */
const plannedEntryAllowed = vine.createRule((_, __, field) => {
  if ((field.meta as Meta).editedOccurredAt !== null) {
    field.report('The {{ field }} field is only for a new entry', 'plannedEntry.edited', field)
    return
  }
  const task = field.parent.recurringTaskId
  if (task !== undefined && task !== null && task !== '') {
    field.report(
      'The {{ field }} field cannot be sent with a recurring task',
      'plannedEntry.withTask',
      field
    )
  }
})

/**
 * An entry of the log, new or edited (docs/features/13-log.md): its
 * category, its local date and time, turned into an instant, the fields
 * of its category and its comment. A field of another category is
 * refused when filled; an empty field is absent. Truncating to the minute
 * is left to LogEntryService. An edited entry whose local date and time
 * are unchanged keeps its instant, which is not checked again.
 *
 * The recurring task it completes, or, for a new entry, the planned entry
 * it completes (docs/features/15-routine.md): LogEntryService checks
 * under lock that they exist on the vivarium, in the category.
 */
export const logEntryValidator = vine.withMetaData<Meta>().create({
  ...entryFields(true),
  occurredAt: vine
    .string()
    .trim()
    .use(
      localDateTime({
        timezone: (meta: Meta) => meta.timezone,
        notBefore: (meta: Meta) => meta.startedOn,
        kept: (meta: Meta) => meta.editedOccurredAt,
        keptIsValid: true,
      })
    )
    .transform((value, field) => {
      const meta = field.meta as Meta
      return resolveLocalDateTime(value, meta.timezone, meta.editedOccurredAt)!
    }),
  recurringTaskId: vine.string().uuid().optional(),
  plannedEntryId: vine.string().uuid().use(plannedEntryAllowed()).optional(),
})

export type LogEntryData = Infer<typeof logEntryValidator>
