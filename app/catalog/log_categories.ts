import type { VivariumKind } from '#models/vivarium'

/**
 * Categories of the entries of the log (docs/features/13-log.md,
 * docs/CONTEXT.md), mirrored by the "log_entries_category_check"
 * constraint. Their labels come from the translations ("log.categories").
 */
export const LOG_CATEGORIES = [
  'water_change',
  'top_off',
  'product',
  'maintenance',
  'pruning',
  'note',
] as const
export type LogCategory = (typeof LOG_CATEGORIES)[number]

/**
 * Units of the dose of a product, mirrored by the
 * "log_entries_dose_unit_check" constraint. Their labels, agreed with the
 * number, come from the translations ("log.units").
 */
export const DOSE_UNITS = ['ml', 'l', 'g', 'mg', 'drop', 'tablet', 'scoop', 'pump'] as const
export type DoseUnit = (typeof DOSE_UNITS)[number]

/**
 * Fields an entry may have besides its date and its comment, one column
 * each (ADR 0011).
 */
export const LOG_FIELDS = ['volumeLiters', 'productName', 'dose', 'doseUnit', 'task'] as const
export type LogField = (typeof LOG_FIELDS)[number]

/**
 * Whether a category requires a field or only accepts it. A field it
 * does not name is refused.
 */
type Requirement = 'required' | 'optional'

export interface LogCategoryDefinition {
  code: LogCategory
  /**
   * Fields of its own: the others are refused, and emptied when an
   * entry changes to this category.
   */
  fields: Partial<Record<LogField, Requirement>>
  comment: Requirement
  /**
   * Kinds of vivarium it applies to: no water to change in a terrarium.
   */
  kinds: readonly VivariumKind[]
}

const ALL_KINDS = ['aquarium', 'terrarium', 'paludarium'] as const
const WITH_WATER = ['aquarium', 'paludarium'] as const

/**
 * Bounds of the numbers of an entry, the limits of their column type
 * ("numeric(8,2)" and "numeric(7,2)"): two decimals at most.
 */
export const VOLUME_MAX = 999_999.99
export const DOSE_MAX = 99_999.99
export const QUANTITY_DECIMALS = 2

export const LOG_CATEGORY_DEFINITIONS: readonly LogCategoryDefinition[] = [
  {
    code: 'water_change',
    fields: { volumeLiters: 'required' },
    comment: 'optional',
    kinds: WITH_WATER,
  },
  { code: 'top_off', fields: { volumeLiters: 'optional' }, comment: 'optional', kinds: WITH_WATER },
  {
    code: 'product',
    fields: { productName: 'required', dose: 'optional', doseUnit: 'optional' },
    comment: 'optional',
    kinds: ALL_KINDS,
  },
  { code: 'maintenance', fields: { task: 'required' }, comment: 'optional', kinds: ALL_KINDS },
  { code: 'pruning', fields: {}, comment: 'optional', kinds: ALL_KINDS },
  { code: 'note', fields: {}, comment: 'required', kinds: ALL_KINDS },
]

/**
 * The definition of a category, undefined for an unknown code.
 */
export function findLogCategory(code: unknown) {
  return LOG_CATEGORY_DEFINITIONS.find((category) => category.code === code)
}

/**
 * The categories that apply to a kind of vivarium, in their order: those
 * the form and the filter of the log offer.
 */
export function logCategoriesFor(kind: VivariumKind) {
  return LOG_CATEGORY_DEFINITIONS.filter((category) => category.kinds.includes(kind))
}
