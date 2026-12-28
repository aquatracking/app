import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * The entry of the log a photo is attached to, if any
 * (docs/features/23-log-photos.md). The composite key refuses an entry of
 * another vivarium; deleting an entry detaches its photos, whose vivarium
 * stays: only "log_entry_id" is set to null.
 */
export default class extends BaseSchema {
  protected tableName = 'photos'

  async up() {
    this.schema.alterTable('log_entries', (table) => {
      table.unique(['id', 'vivarium_id'])
    })
    this.schema.alterTable(this.tableName, (table) => {
      table.uuid('log_entry_id').nullable()
      table.index(['log_entry_id', 'id'])
    })
    this.schema.raw(`
      alter table photos add constraint photos_log_entry_foreign
      foreign key (log_entry_id, vivarium_id) references log_entries (id, vivarium_id)
      on delete set null (log_entry_id)
    `)
  }

  /**
   * The photos stay, detached.
   */
  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropForeign([], 'photos_log_entry_foreign')
      table.dropColumn('log_entry_id')
    })
    this.schema.alterTable('log_entries', (table) => {
      table.dropUnique(['id', 'vivarium_id'])
    })
  }
}
