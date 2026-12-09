import { BaseSchema } from '@adonisjs/lucid/schema'

type TableBuilder = Parameters<Parameters<BaseSchema['schema']['createTable']>[1]>[0]

/**
 * Columns of the template of a recurring task or a planned entry
 * (docs/features/15-routine.md, ADR 0013): those of a log entry, with the
 * same CHECK constraints of value and of category, without the fields a
 * category requires: what is missing is entered when it is completed.
 */
function templateColumns(table: TableBuilder, name: string) {
  table.text('category').notNullable()
  table.decimal('volume_liters', 8, 2).nullable()
  table.text('product_name').nullable()
  table.text('task').nullable()
  table.decimal('dose', 7, 2).nullable()
  table.text('dose_unit').nullable()
  table.text('comment').nullable()

  table.check(
    `category in ('water_change', 'top_off', 'product', 'maintenance', 'pruning', 'note')`,
    [],
    `${name}_category_check`
  )
  table.check('volume_liters > 0', [], `${name}_volume_liters_check`)
  table.check('dose > 0', [], `${name}_dose_check`)
  table.check(
    `dose_unit in ('ml', 'l', 'g', 'mg', 'drop', 'tablet', 'scoop', 'pump')`,
    [],
    `${name}_dose_unit_check`
  )
  table.check(
    `char_length(product_name) between 1 and 100 and product_name !~ '^\\s|\\s$'`,
    [],
    `${name}_product_name_check`
  )
  table.check(
    `char_length(task) between 1 and 100 and task !~ '^\\s|\\s$'`,
    [],
    `${name}_task_check`
  )
  table.check(
    `char_length(comment) between 1 and 2000 and comment !~ '^\\s|\\s$'`,
    [],
    `${name}_comment_check`
  )

  /**
   * Each column only for its categories; none is required, but the
   * comment of a note.
   */
  table.check(
    `volume_liters is null or category in ('water_change', 'top_off')`,
    [],
    `${name}_volume_category_check`
  )
  table.check(
    `product_name is null or category = 'product'`,
    [],
    `${name}_product_category_check`
  )
  table.check(
    `(dose is null) = (dose_unit is null) and (dose is null or category = 'product')`,
    [],
    `${name}_dose_category_check`
  )
  table.check(`task is null or category = 'maintenance'`, [], `${name}_task_category_check`)
  table.check(`category <> 'note' or comment is not null`, [], `${name}_comment_category_check`)
}

/**
 * Recurring tasks of the routine of a vivarium, the link of a log entry
 * to the task it completes, and planned entries
 * (docs/features/15-routine.md, ADR 0013). The recurrence is in
 * structured columns, whose CHECK constraints accept only the planned
 * forms.
 */
export default class extends BaseSchema {
  protected tableName = 'recurring_tasks'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table
        .uuid('vivarium_id')
        .notNullable()
        .references('id')
        .inTable('vivariums')
        .onDelete('CASCADE')
      templateColumns(table, this.tableName)

      table.text('frequency').notNullable()
      table.smallint('interval').notNullable()
      table.specificType('weekdays', 'smallint[]').nullable()
      table.smallint('month_day').nullable()
      table.smallint('month_week').nullable()
      table.date('starts_on').notNullable()
      table.date('ends_on').nullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.check(`frequency in ('day', 'week', 'month')`, [], 'recurring_tasks_frequency_check')
      table.check(
        `"interval" >= 1 and "interval" <= case frequency when 'day' then 365 when 'week' then 52 else 12 end`,
        [],
        'recurring_tasks_interval_check'
      )
      table.check(`weekdays <@ '{1,2,3,4,5,6,7}'`, [], 'recurring_tasks_weekdays_check')
      table.check('month_day between 1 and 31', [], 'recurring_tasks_month_day_check')
      table.check('month_week in (1, 2, 3, 4, -1)', [], 'recurring_tasks_month_week_check')
      table.check('ends_on >= starts_on', [], 'recurring_tasks_period_check')

      /**
       * The forms of a recurrence: every N days; every N weeks, on some
       * days; every N months, on a day of the month or on a rank of a day
       * of the week.
       */
      table.check(
        `(frequency = 'day' and weekdays is null and month_day is null and month_week is null)
          or (frequency = 'week' and weekdays is not null and cardinality(weekdays) >= 1
            and month_day is null and month_week is null)
          or (frequency = 'month' and month_day is not null and month_week is null
            and weekdays is null)
          or (frequency = 'month' and month_week is not null and weekdays is not null
            and cardinality(weekdays) = 1 and month_day is null)`,
        [],
        'recurring_tasks_form_check'
      )

      /**
       * Target of the composite foreign key of "log_entries": a linked
       * entry is of the vivarium and of the category of its task.
       */
      table.unique(['id', 'vivarium_id', 'category'])
      table.index(['vivarium_id'])
    })

    this.schema.alterTable('log_entries', (table) => {
      table.uuid('recurring_task_id').nullable()
      /**
       * The last linked entry of a task, and emptying the link when the
       * task is deleted.
       */
      table.index(['recurring_task_id', 'occurred_at'])
    })
    /**
     * Deleting a task keeps its entries, without link: only the link is
     * emptied (PostgreSQL 15 and later), not the vivarium nor the
     * category.
     */
    this.schema.raw(
      `alter table log_entries add constraint log_entries_recurring_task_foreign
        foreign key (recurring_task_id, vivarium_id, category)
        references recurring_tasks (id, vivarium_id, category)
        on delete set null (recurring_task_id)`
    )

    /**
     * Planned entries: a template and an optional local date. Completed,
     * one is deleted in the transaction that creates the log entry: no
     * column links them.
     */
    this.schema.createTable('planned_entries', (table) => {
      table.uuid('id').primary()
      table
        .uuid('vivarium_id')
        .notNullable()
        .references('id')
        .inTable('vivariums')
        .onDelete('CASCADE')
      templateColumns(table, 'planned_entries')
      table.date('due_on').nullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.index(['vivarium_id', 'due_on'])
    })
  }

  async down() {
    this.schema.dropTable('planned_entries')
    this.schema.alterTable('log_entries', (table) => {
      table.dropColumn('recurring_task_id')
    })
    this.schema.dropTable(this.tableName)
  }
}
