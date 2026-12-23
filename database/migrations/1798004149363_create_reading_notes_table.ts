import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Notes of the readings of a vivarium (docs/features/20-activity.md,
 * ADR 0018): a reading exists only through its manual measures, so its
 * note is keyed like it, by vivarium and minute.
 */
export default class extends BaseSchema {
  protected tableName = 'reading_notes'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table
        .uuid('vivarium_id')
        .notNullable()
        .references('id')
        .inTable('vivariums')
        .onDelete('CASCADE')
      table.timestamp('measured_at', { useTz: true }).notNullable()
      table.text('note').notNullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.unique(['vivarium_id', 'measured_at'])
      table.check(
        `char_length(note) between 1 and 2000 and note !~ '^\\s|\\s$'`,
        [],
        'reading_notes_note_check'
      )
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
