import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Measures sent by a sensor (docs/features/12-sensors.md, ADR 0010):
 * the sensor of each, and the indexes that keep the readings fast once
 * sensors outnumber them.
 */
export default class extends BaseSchema {
  protected tableName = 'measures'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      /**
       * NO ACTION rather than RESTRICT: deleting a vivarium deletes its
       * measures and its sensors in the same statement, checked at its
       * end. A sensor with measures is never deleted on its own.
       */
      table.uuid('device_id').nullable().references('id').inTable('devices').onDelete('NO ACTION')
      table.check(`(source = 'device') = (device_id is not null)`, [], 'measures_device_id_check')

      /**
       * The history of a sensor and the deletion of a period.
       */
      table.index(['device_id', 'measured_at'])
    })

    /**
     * The readings only: their history, filtered by type or not, and the
     * last reading, without scanning the measures of the sensors.
     */
    this.schema.raw(
      `create index measures_manual_vivarium_id_measured_at_index on measures (vivarium_id, measured_at) where source = 'manual'`
    )
    this.schema.raw(
      `create index measures_manual_vivarium_id_measure_type_id_measured_at_index on measures (vivarium_id, measure_type_id, measured_at) where source = 'manual'`
    )
  }

  async down() {
    this.schema.raw('drop index measures_manual_vivarium_id_measure_type_id_measured_at_index')
    this.schema.raw('drop index measures_manual_vivarium_id_measured_at_index')
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['device_id', 'measured_at'])
      table.dropChecks(['measures_device_id_check'])
      table.dropColumn('device_id')
    })
  }
}
