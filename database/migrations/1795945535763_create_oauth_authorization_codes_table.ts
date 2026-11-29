import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * One-time OAuth authorization codes, valid 5 minutes
 * (docs/features/08-mcp.md). The connected app is created when the code
 * is exchanged.
 */
export default class extends BaseSchema {
  protected tableName = 'oauth_authorization_codes'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.text('token_hash').notNullable().unique()
      table.text('client_id').notNullable()
      table.text('client_name').notNullable()
      table.text('redirect_uri').notNullable()
      table.text('code_challenge').notNullable()
      table.specificType('scopes', 'text[]').notNullable()
      table.timestamp('expires_at', { useTz: true }).notNullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
    })
    this.schema.raw(`
      alter table oauth_authorization_codes
        add constraint oauth_authorization_codes_client_id_check check (char_length(client_id) <= 2048),
        add constraint oauth_authorization_codes_client_name_check check (char_length(client_name) <= 200),
        add constraint oauth_authorization_codes_scopes_check
          check (scopes = '{read}' or scopes = '{read,write}')
    `)
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
