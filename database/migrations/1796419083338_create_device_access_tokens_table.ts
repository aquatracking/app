import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Access tokens of the sensors (docs/features/12-sensors.md): the
 * structure of "auth_access_tokens", with "devices" as tokenable model,
 * so that the foreign key points to it. No expiry, and one token per
 * sensor at most.
 */
export default class extends BaseSchema {
  protected tableName = 'device_access_tokens'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments()
      table
        .uuid('tokenable_id')
        .notNullable()
        .unique()
        .references('id')
        .inTable('devices')
        .onDelete('CASCADE')
      table.string('type').notNullable()
      table.string('name').nullable()
      table.text('hash').notNullable().unique()
      table.text('abilities').notNullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('last_used_at', { useTz: true }).nullable()
      table.timestamp('expires_at', { useTz: true }).nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
