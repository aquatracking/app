import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Instructions of a recurring task and a planned entry
 * (docs/features/15-routine.md, "Modèle"): free text shown on the task,
 * never copied to the log entry, with the CHECK constraint of a comment.
 */
const TABLES = ['recurring_tasks', 'planned_entries'] as const

export default class extends BaseSchema {
  async up() {
    for (const name of TABLES) {
      this.schema.alterTable(name, (table) => {
        table.text('instructions').nullable()
        table.check(
          `char_length(instructions) between 1 and 2000 and instructions !~ '^\\s|\\s$'`,
          [],
          `${name}_instructions_check`
        )
      })
    }
  }

  async down() {
    for (const name of TABLES) {
      this.schema.alterTable(name, (table) => {
        table.dropChecks(`${name}_instructions_check`)
        table.dropColumn('instructions')
      })
    }
  }
}
