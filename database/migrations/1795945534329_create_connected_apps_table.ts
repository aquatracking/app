import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Connected apps of the assistants (docs/features/08-mcp.md): one per
 * user and client, with its rights and its current refresh token.
 */
export default class extends BaseSchema {
  protected tableName = 'connected_apps'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.text('client_id').notNullable()
      table.text('client_name').notNullable()
      table.specificType('scopes', 'text[]').notNullable()
      table.text('refresh_token_hash').notNullable().unique()
      table.timestamp('last_used_at', { useTz: true }).nullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.unique(['user_id', 'client_id'])
    })
    this.schema.raw(`
      alter table connected_apps
        add constraint connected_apps_client_id_check check (char_length(client_id) <= 2048),
        add constraint connected_apps_client_name_check check (char_length(client_name) <= 200),
        add constraint connected_apps_scopes_check check (scopes = '{read}' or scopes = '{read,write}')
    `)
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
