import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Sensors of a vivarium (docs/features/12-sensors.md): a name, a state
 * and the result of their last send.
 */
export default class extends BaseSchema {
  protected tableName = 'devices'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table
        .uuid('vivarium_id')
        .notNullable()
        .references('id')
        .inTable('vivariums')
        .onDelete('CASCADE')
      table.text('name').notNullable()
      table.timestamp('disabled_at', { useTz: true }).nullable()
      table.timestamp('last_sent_at', { useTz: true }).nullable()
      table.text('last_status').nullable()
      table.jsonb('last_rejections').nullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.check(
        `last_status in ('accepted', 'partial', 'rejected')`,
        [],
        'devices_last_status_check'
      )
    })

    /**
     * One name per vivarium, case ignored, disabled sensors included.
     * Also serves the sensors of a vivarium.
     */
    this.schema.raw(
      'create unique index devices_vivarium_id_name_unique on devices (vivarium_id, lower(name))'
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
