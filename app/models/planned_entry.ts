import { compose } from '@adonisjs/core/helpers'
import { PlannedEntrySchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import Inhabitant from '#models/inhabitant'
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import type { DoseUnit, LogCategory, Movement } from '#catalog/log_categories'

/**
 * An entry of the log that has not happened yet (docs/CONTEXT.md,
 * "Entrée prévue"): a template and an optional local date, its due date.
 * Completing it creates the log entry and deletes it, without any link;
 * dropping it deletes it.
 */
export default class PlannedEntry extends compose(PlannedEntrySchema, withUuidV7) {
  declare category: LogCategory
  declare doseUnit: DoseUnit | null
  declare movement: Movement | null

  /**
   * The inhabitant of a template of the "inhabitants" category, if it
   * names one (docs/features/17-population.md).
   */
  @belongsTo(() => Inhabitant)
  declare inhabitant: BelongsTo<typeof Inhabitant>

  /**
   * Whether dropping it deletes the card of its inhabitant
   * (docs/features/18-planned-inhabitants.md, "Renoncer"), as read by
   * RoutineService ("$extras.drop_deletes_inhabitant"): an arrival or a
   * birth planned of an inhabitant without entry that nothing else
   * designates. False when it was not read.
   */
  get dropDeletesInhabitant() {
    return this.$extras.drop_deletes_inhabitant === true
  }

  /**
   * Its date, "YYYY-MM-DD", null without one.
   */
  get dueDate() {
    return this.dueOn?.toISODate() ?? null
  }
}
