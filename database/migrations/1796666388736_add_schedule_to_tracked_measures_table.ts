import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Schedule of a tracked measure, in days: how often it is to be measured
 * again and after how long its last value is stale
 * (docs/features/14-measure-schedule.md).
 */
const DURATIONS = ['measure_every_days', 'stale_after_days'] as const

/**
 * Default schedule of each measure type, as "[measure every, stale
 * after]": the values of the catalog at the date of this migration,
 * written here because the catalog may change afterwards. A type absent
 * from the list (illuminance) has no duration.
 */
const DEFAULT_SCHEDULES: Record<string, [number, number]> = {
  temperature: [1, 2],
  humidity: [1, 2],
  no3: [7, 14],
  salinity: [7, 14],
  specific_gravity: [7, 14],
  conductivity: [7, 14],
  ph: [14, 30],
  kh: [14, 30],
  po4: [14, 30],
  ca: [14, 30],
  mg: [14, 30],
  gh: [30, 60],
  no2: [30, 60],
  nh3: [30, 60],
  fe: [30, 60],
  co2: [30, 60],
}

export default class extends BaseSchema {
  protected tableName = 'tracked_measures'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      for (const duration of DURATIONS) {
        table.smallint(duration).nullable()
        table.check(
          `${duration} is null or ${duration} between 1 and 365`,
          [],
          `tracked_measures_${duration}_check`
        )
      }
      table.check(
        'measure_every_days is null or stale_after_days is null or measure_every_days <= stale_after_days',
        [],
        'tracked_measures_measure_every_days_stale_after_days_check'
      )
    })

    /**
     * The tracked measures that exist get the default schedule of their
     * type, on vivariums in service and archived alike.
     */
    const schedules = Object.entries(DEFAULT_SCHEDULES)
    this.schema.raw(
      this.db
        .rawQuery(
          `update tracked_measures
            set measure_every_days = schedules.measure_every_days,
              stale_after_days = schedules.stale_after_days
            from measure_types, (values ${schedules.map(() => '(?, ?::smallint, ?::smallint)').join(', ')})
              as schedules(code, measure_every_days, stale_after_days)
            where measure_types.id = tracked_measures.measure_type_id
              and measure_types.code = schedules.code`,
          schedules.flatMap(([code, [measureEvery, staleAfter]]) => [
            code,
            measureEvery,
            staleAfter,
          ])
        )
        .toQuery()
    )
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropChecks('tracked_measures_measure_every_days_stale_after_days_check')
      for (const duration of DURATIONS) {
        table.dropChecks(`tracked_measures_${duration}_check`)
      }
      table.dropColumns(...DURATIONS)
    })
  }
}
