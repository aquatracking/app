import { BaseTransformer } from '@adonisjs/core/transformers'
import type { PlannedView } from '#services/agenda_service'

/**
 * A planned entry (docs/features/15-routine.md): its template, its
 * instructions and its title, its date ("YYYY-MM-DD", null without one) and its mark for the
 * viewer, none on an archived vivarium; whether dropping it would also
 * delete the card of its inhabitant (docs/features/18-planned-inhabitants.md,
 * "Renoncer"), read with it, and the displayed name of that inhabitant,
 * which the pages of the population link to its page.
 */
export default class PlannedEntryTransformer extends BaseTransformer<PlannedView> {
  constructor(
    resource: PlannedView,
    protected archived = false
  ) {
    super(resource)
  }

  toObject() {
    return {
      ...this.forOption(),
      ...this.pick(this.resource.entry, [
        'volumeLiters',
        'dose',
        'doseUnit',
        'quantity',
        'comment',
        'instructions',
      ]),
      inhabitantName: this.resource.entry.inhabitant?.displayName ?? null,
      dropDeletesInhabitant: this.resource.entry.dropDeletesInhabitant,
    }
  }

  /**
   * A planned entry as an option of the "Completes" field of a log entry:
   * what its preselection compares, the inhabitant it fixes
   * (docs/features/17-population.md), its date and its mark.
   */
  forOption() {
    const { entry, mark, title } = this.resource
    return {
      ...this.pick(entry, [
        'id',
        'vivariumId',
        'category',
        'productName',
        'task',
        'inhabitantId',
        'movement',
      ]),
      title,
      dueOn: entry.dueDate,
      mark: this.archived ? null : mark,
    }
  }
}
