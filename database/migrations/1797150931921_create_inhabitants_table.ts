import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Categories of the log before and after the population.
 */
const CATEGORIES = `'water_change', 'top_off', 'product', 'maintenance', 'pruning', 'note'`
const WITH_INHABITANTS = `${CATEGORIES}, 'inhabitants'`

/**
 * Tables whose rows are a log entry or its template (ADR 0013).
 */
const TEMPLATES = ['recurring_tasks', 'planned_entries'] as const

/**
 * Inhabitants of a vivarium and the "inhabitants" category of the log
 * (docs/features/17-population.md, ADR 0015): an inhabitant, its
 * movements as log entries that designate it, with a movement and a
 * quantity, and the same columns in the template of a recurring task or
 * a planned entry. The number of an inhabitant is never stored.
 */
export default class extends BaseSchema {
  protected tableName = 'inhabitants'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table
        .uuid('vivarium_id')
        .notNullable()
        .references('id')
        .inTable('vivariums')
        .onDelete('CASCADE')
      table.text('species').notNullable()
      table.text('scientific_name').nullable()
      table.text('name').nullable()
      table.text('kind').notNullable()
      table.boolean('counted').notNullable().defaultTo(true)

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.check(`kind in ('fauna', 'flora')`, [], 'inhabitants_kind_check')
      table.check(
        `char_length(species) between 1 and 100 and species !~ '^\\s|\\s$'`,
        [],
        'inhabitants_species_check'
      )
      table.check(
        `char_length(scientific_name) between 1 and 150 and scientific_name !~ '^\\s|\\s$'`,
        [],
        'inhabitants_scientific_name_check'
      )
      table.check(
        `char_length(name) between 1 and 50 and name !~ '^\\s|\\s$'`,
        [],
        'inhabitants_name_check'
      )

      /**
       * Target of the composite foreign keys of the entries and the
       * templates: the inhabitant is of their vivarium.
       */
      table.unique(['id', 'vivarium_id'])
    })
    /**
     * Two inhabitants of a vivarium never have the same displayed name,
     * case ignored.
     */
    this.schema.raw(
      `create unique index inhabitants_display_name_unique
        on inhabitants (vivarium_id, lower(coalesce(name, species)))`
    )

    this.schema.alterTable('log_entries', (table) => {
      table.uuid('inhabitant_id').nullable()
      table.text('movement').nullable()
      table.integer('quantity').nullable()
      table.dropChecks('log_entries_category_check')
      table.check(`category in (${WITH_INHABITANTS})`, [], 'log_entries_category_check')
      this.movementChecks(table, 'log_entries')
      /**
       * Required for an "inhabitants" entry, refused for another one; a
       * quantity for an arrival and a count, at least 1 but for a count.
       */
      table.check(
        `(inhabitant_id is not null) = (category = 'inhabitants')
          and (movement is not null) = (category = 'inhabitants')
          and (quantity is null or category = 'inhabitants')
          and (quantity is not null or movement is null or movement not in ('arrival', 'census'))
          and (quantity is null or movement = 'census' or quantity >= 1)`,
        [],
        'log_entries_inhabitant_category_check'
      )
      /**
       * The entries of an inhabitant in the order of its number, and the
       * refusal to delete an inhabitant that an entry designates.
       */
      table.index(['inhabitant_id', 'occurred_at', 'id'])
    })
    this.inhabitantForeignKey('log_entries')

    for (const name of TEMPLATES) {
      this.schema.alterTable(name, (table) => {
        table.uuid('inhabitant_id').nullable()
        table.text('movement').nullable()
        table.integer('quantity').nullable()
        table.dropChecks(`${name}_category_check`)
        table.check(`category in (${WITH_INHABITANTS})`, [], `${name}_category_check`)
        this.movementChecks(table, name)
        /**
         * None required, each only for the "inhabitants" category; a
         * quantity only with a movement, at least 1 but for a count.
         */
        table.check(
          `(inhabitant_id is null or category = 'inhabitants')
            and (movement is null or category = 'inhabitants')
            and (quantity is null or (movement is not null and (movement = 'census' or quantity >= 1)))`,
          [],
          `${name}_inhabitant_category_check`
        )
        /**
         * The refusal to delete an inhabitant that a template designates.
         */
        table.index(['inhabitant_id'])
      })
      this.inhabitantForeignKey(name)
    }
  }

  async down() {
    for (const name of ['log_entries', ...TEMPLATES]) {
      this.schema.raw(`delete from ${name} where category = 'inhabitants'`)
      this.schema.alterTable(name, (table) => {
        table.dropForeign(['inhabitant_id', 'vivarium_id'], `${name}_inhabitant_foreign`)
        table.dropChecks([
          `${name}_inhabitant_category_check`,
          `${name}_movement_check`,
          `${name}_quantity_check`,
          `${name}_category_check`,
        ])
        table.dropColumns('inhabitant_id', 'movement', 'quantity')
        table.check(`category in (${CATEGORIES})`, [], `${name}_category_check`)
      })
    }
    this.schema.dropTable(this.tableName)
  }

  /**
   * The values of a movement and of a quantity.
   */
  private movementChecks(
    table: Parameters<Parameters<BaseSchema['schema']['alterTable']>[1]>[0],
    name: string
  ) {
    table.check(
      `movement in ('arrival', 'birth', 'death', 'removal', 'census')`,
      [],
      `${name}_movement_check`
    )
    table.check('quantity between 0 and 99999', [], `${name}_quantity_check`)
  }

  /**
   * The inhabitant is of the vivarium of the row, and is not deleted while
   * a row designates it: "no action", checked at the end of the
   * statement, lets the deletion of a vivarium remove its inhabitants and
   * its rows in the same statement.
   */
  private inhabitantForeignKey(name: string) {
    this.schema.raw(
      `alter table ${name} add constraint ${name}_inhabitant_foreign
        foreign key (inhabitant_id, vivarium_id)
        references inhabitants (id, vivarium_id)
        on delete no action`
    )
  }
}
