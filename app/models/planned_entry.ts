import { compose } from '@adonisjs/core/helpers'
import { PlannedEntrySchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import type { DoseUnit, LogCategory } from '#catalog/log_categories'

/**
 * An entry of the log that has not happened yet (docs/CONTEXT.md,
 * "Entrée prévue"): a template and an optional local date, its due date.
 * Completing it creates the log entry and deletes it, without any link;
 * dropping it deletes it.
 */
export default class PlannedEntry extends compose(PlannedEntrySchema, withUuidV7) {
  declare category: LogCategory
  declare doseUnit: DoseUnit | null

  /**
   * Its date, "YYYY-MM-DD", null without one.
   */
  get dueDate() {
    return this.dueOn?.toISODate() ?? null
  }
}
