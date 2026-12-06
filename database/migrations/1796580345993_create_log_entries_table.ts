import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Entries of the log of a vivarium (docs/features/13-log.md, ADR 0011):
 * one table, common columns and one typed, nullable column per field of
 * a category. The CHECK constraints keep each column to its categories.
 */
export default class extends BaseSchema {
  protected tableName = 'log_entries'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table
        .uuid('vivarium_id')
        .notNullable()
        .references('id')
        .inTable('vivariums')
        .onDelete('CASCADE')
      /**
       * The user who created the entry, never changed; empty once their
       * account is deleted: the entry stays.
       */
      table.uuid('author_id').nullable().references('id').inTable('users').onDelete('SET NULL')
      table.text('category').notNullable()
      table.timestamp('occurred_at', { useTz: true }).notNullable()
      table.decimal('volume_liters', 8, 2).nullable()
      table.text('product_name').nullable()
      table.text('task').nullable()
      table.decimal('dose', 7, 2).nullable()
      table.text('dose_unit').nullable()
      table.text('comment').nullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.check(
        `category in ('water_change', 'top_off', 'product', 'maintenance', 'pruning', 'note')`,
        [],
        'log_entries_category_check'
      )
      table.check('volume_liters > 0', [], 'log_entries_volume_liters_check')
      table.check('dose > 0', [], 'log_entries_dose_check')
      table.check(
        `dose_unit in ('ml', 'l', 'g', 'mg', 'drop', 'tablet', 'scoop', 'pump')`,
        [],
        'log_entries_dose_unit_check'
      )

      /**
       * Texts: never empty nor with spaces around, within their length.
       * An empty comment is NULL.
       */
      table.check(
        `char_length(product_name) between 1 and 100 and product_name !~ '^\\s|\\s$'`,
        [],
        'log_entries_product_name_check'
      )
      table.check(
        `char_length(task) between 1 and 100 and task !~ '^\\s|\\s$'`,
        [],
        'log_entries_task_check'
      )
      table.check(
        `char_length(comment) between 1 and 2000 and comment !~ '^\\s|\\s$'`,
        [],
        'log_entries_comment_check'
      )

      /**
       * Each column only for its categories, and filled when required.
       */
      table.check(
        `(volume_liters is null or category in ('water_change', 'top_off'))
          and (category <> 'water_change' or volume_liters is not null)`,
        [],
        'log_entries_volume_category_check'
      )
      table.check(
        `(product_name is not null) = (category = 'product')`,
        [],
        'log_entries_product_category_check'
      )
      table.check(
        `(dose is null) = (dose_unit is null) and (dose is null or category = 'product')`,
        [],
        'log_entries_dose_category_check'
      )
      table.check(
        `(task is not null) = (category = 'maintenance')`,
        [],
        'log_entries_task_category_check'
      )
      table.check(
        `category <> 'note' or comment is not null`,
        [],
        'log_entries_comment_category_check'
      )

      /**
       * The log page and the oldest entry of a vivarium.
       */
      table.index(['vivarium_id', 'occurred_at'])
      /**
       * The log filtered by category.
       */
      table.index(['vivarium_id', 'category', 'occurred_at'])
      /**
       * Emptying the author when an account is deleted.
       */
      table.index(['author_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
