import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Framing of the photo of a vivarium (docs/features/21-tank-shape-and-framing.md),
 * in fractions of the photo: the center of the frame and its height. The
 * ratio, width ÷ height, is that of the photo. The photos that exist have
 * no framing.
 */
const CHECKS = {
  framing_x: 'framing_x between 0 and 1',
  framing_y: 'framing_y between 0 and 1',
  framing_height: 'framing_height > 0 and framing_height <= 1',
  framing_photo_ratio: 'framing_photo_ratio > 0',
}

export default class extends BaseSchema {
  protected tableName = 'vivariums'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      for (const [column, check] of Object.entries(CHECKS)) {
        table.double(column).nullable()
        table.check(check, [], `vivariums_${column}_check`)
      }
      table.check(
        `num_nonnulls(framing_x, framing_y, framing_height, framing_photo_ratio) = 0
          or (num_nonnulls(framing_x, framing_y, framing_height, framing_photo_ratio) = 4
            and image_path is not null)`,
        [],
        'vivariums_framing_check'
      )
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropChecks('vivariums_framing_check')
      for (const column of Object.keys(CHECKS)) {
        table.dropChecks(`vivariums_${column}_check`)
      }
      table.dropColumns(...Object.keys(CHECKS))
    })
  }
}
