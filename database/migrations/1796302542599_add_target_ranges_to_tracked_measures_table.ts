import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Bounds of a tracked measure, in their order: a missing bound does not
 * limit its side (docs/features/10-target-ranges.md).
 */
const BOUNDS = ['alert_min', 'target_min', 'target_max', 'alert_max'] as const

/**
 * Every pair of bounds, the lower one first: a missing bound in the
 * middle does not prevent comparing the others.
 */
const PAIRS = BOUNDS.flatMap((lower, index) =>
  BOUNDS.slice(index + 1).map((higher) => [lower, higher] as const)
)

export default class extends BaseSchema {
  protected tableName = 'tracked_measures'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      for (const bound of BOUNDS) {
        table.decimal(bound, 10, 3).nullable()
      }
      for (const [lower, higher] of PAIRS) {
        table.check(
          `${lower} is null or ${higher} is null or ${lower} <= ${higher}`,
          [],
          `tracked_measures_${lower}_${higher}_check`
        )
      }
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      for (const [lower, higher] of PAIRS) {
        table.dropChecks(`tracked_measures_${lower}_${higher}_check`)
      }
      table.dropColumns(...BOUNDS)
    })
  }
}
