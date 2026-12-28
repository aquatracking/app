import { BaseSchema } from '@adonisjs/lucid/schema'

const FRAMING_CHECKS = {
  framing_x: 'framing_x between 0 and 1',
  framing_y: 'framing_y between 0 and 1',
  framing_height: 'framing_height > 0 and framing_height <= 1',
  framing_photo_ratio: 'framing_photo_ratio > 0',
}
const FRAMING_COLUMNS = Object.keys(FRAMING_CHECKS)
const FRAMING = FRAMING_COLUMNS.join(', ')

/**
 * Photos of the vivariums (docs/features/22-gallery.md, ADR 0019), of
 * which one at most is the cover. The image of each vivarium becomes its
 * first photo and its cover, under the id that names its file: no file is
 * touched, either way.
 */
export default class extends BaseSchema {
  protected tableName = 'photos'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table
        .uuid('vivarium_id')
        .notNullable()
        .references('id')
        .inTable('vivariums')
        .onDelete('CASCADE')
      table.uuid('author_id').nullable().references('id').inTable('users').onDelete('SET NULL')
      table.date('taken_on').notNullable()
      table.text('caption').nullable()
      table.boolean('in_gallery').notNullable().defaultTo(false)
      table.boolean('is_cover').notNullable().defaultTo(false)
      for (const [column, check] of Object.entries(FRAMING_CHECKS)) {
        table.double(column).nullable()
        table.check(check, [], `photos_${column}_check`)
      }

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()

      table.check('char_length(caption) between 1 and 500', [], 'photos_caption_check')
      table.check(`num_nonnulls(${FRAMING}) in (0, 4)`, [], 'photos_framing_check')
      table.check('in_gallery or not is_cover', [], 'photos_cover_check')
      table.index(['vivarium_id', 'in_gallery', 'taken_on', 'id'])
    })
    this.schema.raw(
      'create unique index photos_cover_unique on photos (vivarium_id) where is_cover'
    )

    /**
     * The file is "<vivarium_id>/<uuidv7>.webp". The first 48 bits of a
     * UUIDv7 are the milliseconds since the Unix epoch: the instant the
     * image was sent, decoded here as PostgreSQL 16 has no function for it.
     */
    this.schema.raw(`
      insert into photos (id, vivarium_id, author_id, taken_on, in_gallery, is_cover,
        ${FRAMING}, created_at, updated_at)
      select sent.id, vivariums.id, users.id,
        (sent.sent_at at time zone users.timezone)::date, true, true,
        ${FRAMING_COLUMNS.map((column) => `vivariums.${column}`).join(', ')},
        sent.sent_at, sent.sent_at
      from vivariums
      join users on users.id = vivariums.user_id
      cross join lateral (
        select split_part(split_part(vivariums.image_path, '/', 2), '.', 1)::uuid as id
      ) as file
      cross join lateral (
        select file.id, to_timestamp(
          ('x' || lpad(left(replace(file.id::text, '-', ''), 12), 16, '0'))::bit(64)::bigint
            / 1000.0
        ) as sent_at
      ) as sent
      where vivariums.image_path is not null
    `)

    this.schema.alterTable('vivariums', (table) => {
      table.dropChecks('vivariums_framing_check')
      for (const column of FRAMING_COLUMNS) {
        table.dropChecks(`vivariums_${column}_check`)
      }
      table.dropColumns('image_path', ...FRAMING_COLUMNS)
    })
  }

  /**
   * Gives each vivarium the image and the framing of its cover. The other
   * photos are lost, and their files stay on the disk.
   */
  async down() {
    this.schema.alterTable('vivariums', (table) => {
      table.text('image_path').nullable()
      for (const [column, check] of Object.entries(FRAMING_CHECKS)) {
        table.double(column).nullable()
        table.check(check, [], `vivariums_${column}_check`)
      }
      table.check(
        `num_nonnulls(${FRAMING}) = 0
          or (num_nonnulls(${FRAMING}) = 4 and image_path is not null)`,
        [],
        'vivariums_framing_check'
      )
    })
    this.schema.raw(`
      update vivariums
      set image_path = photos.vivarium_id || '/' || photos.id || '.webp',
        ${FRAMING_COLUMNS.map((column) => `${column} = photos.${column}`).join(', ')}
      from photos
      where photos.vivarium_id = vivariums.id and photos.is_cover
    `)
    this.schema.dropTable(this.tableName)
  }
}
