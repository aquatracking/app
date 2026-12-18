import vine from '@vinejs/vine'
import type { Infer } from '@vinejs/vine/types'
import { INHABITANT_KINDS } from '#models/inhabitant'
import { QUANTITY_MAX } from '#catalog/log_categories'
import { localDateTime, resolveLocalDateTime } from '#validators/rules/local_date_time'
import { localDate } from '#validators/rules/local_date'
import { instructionsField } from '#validators/recurring_task'

/**
 * Movements of the first entry of an inhabitant: arrived, born in the
 * vivarium, or already there ("Déjà présent", a count)
 * (docs/features/17-population.md, "Créer un habitant").
 */
export const FIRST_MOVEMENTS = ['arrival', 'birth', 'census'] as const

/**
 * Metadata of the inhabitant validators: the time zone of the user and
 * the set-up date ("YYYY-MM-DD") of the vivarium, for the date of the
 * first entry.
 */
type Meta = {
  timezone: string
  startedOn: string
}

/**
 * A text of the card: kept as entered, spaces around removed.
 */
const text = (max: number) => vine.string().trim().minLength(1).maxLength(max)

/**
 * The card of an inhabitant (docs/features/17-population.md, "Habitant"):
 * its species, required, its scientific name and its name, optional, and
 * whether it is counted, yes by default. Two inhabitants of a vivarium
 * never have the same displayed name: the unique index refuses it, and
 * InhabitantService reports it on the name.
 */
const card = {
  species: text(100),
  scientificName: text(150).optional(),
  name: text(50).optional(),
  counted: vine.boolean().optional(),
}

/**
 * A birth only for fauna: a plant grows by cuttings, seen by a count.
 */
const faunaBirth = vine.createRule((value, _, field) => {
  if (value === 'birth' && field.parent.kind === 'flora') {
    field.report('The {{ field }} field does not apply to flora', 'movement.flora', field)
  }
})

/**
 * A new inhabitant with its first entry, in one window: its card, fauna
 * or flora, then how it arrived (an arrival by default, a birth or a
 * count of individuals already there), with a quantity of 1 to 99,999,
 * even for an inhabitant not counted, its local date and time with the
 * rules of the log, and an optional comment.
 */
export const createInhabitantValidator = vine.withMetaData<Meta>().create({
  ...card,
  kind: vine.enum(INHABITANT_KINDS),
  movement: vine.enum(FIRST_MOVEMENTS).use(faunaBirth()).optional(),
  quantity: vine.number().withoutDecimals().range([1, QUANTITY_MAX]),
  occurredAt: vine
    .string()
    .trim()
    .use(
      localDateTime({
        timezone: (meta: Meta) => meta.timezone,
        notBefore: (meta: Meta) => meta.startedOn,
      })
    )
    .transform((value, field) => resolveLocalDateTime(value, (field.meta as Meta).timezone)!),
  comment: text(2000).optional(),
})

export type CreateInhabitantData = Infer<typeof createInhabitantValidator>

/**
 * Movements of the arrival or birth planned of a new inhabitant, an
 * arrival by default (docs/features/18-planned-inhabitants.md, "Prévoir
 * un nouvel habitant").
 */
export const PLANNED_MOVEMENTS = ['arrival', 'birth'] as const

/**
 * A new inhabitant planned, in the same window: its card, fauna or flora,
 * then how it will arrive, an optional quantity of 1 to 99,999, an
 * optional date, today or later in the time zone of the user, an
 * optional comment and optional instructions.
 */
export const planInhabitantValidator = vine.withMetaData<Meta>().create({
  ...card,
  kind: vine.enum(INHABITANT_KINDS),
  movement: vine.enum(PLANNED_MOVEMENTS).use(faunaBirth()).optional(),
  quantity: vine.number().withoutDecimals().range([1, QUANTITY_MAX]).optional(),
  dueOn: vine
    .string()
    .trim()
    .use(localDate({ timezone: (meta: Meta) => meta.timezone, kept: () => null }))
    .optional(),
  comment: text(2000).optional(),
  instructions: instructionsField(),
})

export type PlanInhabitantData = Infer<typeof planInhabitantValidator>

/**
 * Refuses a field sent that cannot change.
 */
const unchangeable = vine.createRule((_, __, field) => {
  field.report('The {{ field }} field cannot change', 'inhabitant.kindFixed', field)
})

/**
 * The edited card of an inhabitant: fauna or flora does not change.
 */
export const updateInhabitantValidator = vine.create({
  ...card,
  kind: vine.any().use(unchangeable()).optional(),
})

export type UpdateInhabitantData = Infer<typeof updateInhabitantValidator>
