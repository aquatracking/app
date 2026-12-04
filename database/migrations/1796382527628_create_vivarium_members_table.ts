import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Members of a shared vivarium (docs/features/10-sharing.md). The owner
 * stays "vivariums.user_id" and has no row here.
 */
export default class extends BaseSchema {
  protected tableName = 'vivarium_members'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table
        .uuid('vivarium_id')
        .notNullable()
        .references('id')
        .inTable('vivariums')
        .onDelete('CASCADE')
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      /**
       * A user is a member of a vivarium once, including when two
       * additions cross. Also serves the members of a vivarium and the
       * membership check of VivariumPolicy.
       */
      table.unique(['vivarium_id', 'user_id'])

      /**
       * The vivariums shared with a user (home page, list_vivariums).
       */
      table.index(['user_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
