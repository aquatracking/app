import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Standard table of the @adonisjs/auth access tokens, issued to the
 * connected apps of the assistants (ADR 0008): a uuid "tokenable_id" to
 * match "connected_apps.id", deleted with it.
 */
export default class extends BaseSchema {
  protected tableName = 'auth_access_tokens'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments()
      table
        .uuid('tokenable_id')
        .notNullable()
        .references('id')
        .inTable('connected_apps')
        .onDelete('CASCADE')
      table.string('type').notNullable()
      table.string('name').nullable()
      table.text('hash').notNullable().unique()
      table.text('abilities').notNullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('last_used_at', { useTz: true }).nullable()
      table.timestamp('expires_at', { useTz: true }).notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
