import { v7 as uuidv7 } from 'uuid'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { readdir } from 'node:fs/promises'
import Photo from '#models/photo'
import db from '@adonisjs/lucid/services/db'
import ace from '@adonisjs/core/services/ace'
import app from '@adonisjs/core/services/app'
import drive from '@adonisjs/drive/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import {
  filesOf,
  FRAMING,
  photosOf,
  storeCover,
  storePhoto,
  writeFiles,
} from '#tests/helpers/photos'

/**
 * The migration that turns the image of each vivarium into its first photo
 * (docs/features/22-gallery.md). It is cancelled and replayed out of any
 * global transaction (docs/architecture.md): the database is emptied by
 * truncation.
 */

const MIGRATION = '1798488985293_create_photos_table'

/**
 * Runs a migration command without regenerating "database/schema.ts".
 */
async function migration(command: 'run' | 'rollback', args: string[] = []) {
  const { exitCode, error } = await ace.exec(`migration:${command}`, [
    '--compact-output',
    '--no-schema-generate',
    ...args,
  ])
  if (exitCode) {
    throw error ?? new Error(`migration:${command} failed`)
  }
}

/**
 * Number of migrations from this one to the last one.
 */
async function migrationsSince() {
  const files = await readdir(app.migrationsPath())
  const names = files.map((file) => file.replace(/\.ts$/, '')).sort()
  return names.length - names.indexOf(MIGRATION)
}

/**
 * The images and the framings of the vivariums before the migration, by
 * SQL: the models only know the columns after it.
 */
async function images() {
  const { rows } = await db.rawQuery(
    `select id, image_path, framing_x, framing_y, framing_height, framing_photo_ratio
      from vivariums`
  )
  return new Map(
    (rows as { id: string; image_path: string | null }[]).map(({ id, ...row }) => [id, row])
  )
}

const NO_IMAGE = {
  image_path: null,
  framing_x: null,
  framing_y: null,
  framing_height: null,
  framing_photo_ratio: null,
}

test.group('Photos: migration', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })
  /**
   * Whatever the result, the other tests find every migration run.
   */
  group.each.teardown(() => migration('run'))
  group.teardown(() => testUtils.db().seed())

  test('GAL-33 the image of each vivarium becomes its cover, dated from the day it was sent for its owner, and the rollback gives it back', async ({
    assert,
  }) => {
    /**
     * Sent at the same instant, on two different days.
     */
    const sentAt = DateTime.fromISO('2025-03-14T23:30:00.123Z')
    const paris = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const honolulu = await UserFactory.merge({ timezone: 'Pacific/Honolulu' }).create()
    const framed = await VivariumFactory.merge({ userId: paris.id }).create()
    const unframed = await VivariumFactory.merge({
      userId: honolulu.id,
      archivedAt: DateTime.now(),
    }).create()
    const [without, uncovered] = await VivariumFactory.merge({ userId: paris.id }).createMany(2)

    const cover = await writeFiles(
      await storeCover(framed, { id: uuidv7({ msecs: sentAt.toMillis() }), ...FRAMING })
    )
    const other = await writeFiles(
      await storeCover(unframed, { id: uuidv7({ msecs: sentAt.toMillis() }) })
    )
    await storePhoto(framed)
    await storePhoto(uncovered)
    const files = [await filesOf(framed), await filesOf(unframed)]

    await migration('rollback', [`--step=${await migrationsSince()}`])

    const before = await images()
    assert.deepEqual(before.get(framed.id), {
      image_path: cover.imagePath,
      framing_x: FRAMING.framingX,
      framing_y: FRAMING.framingY,
      framing_height: FRAMING.framingHeight,
      framing_photo_ratio: FRAMING.framingPhotoRatio,
    } as never)
    assert.deepEqual(before.get(unframed.id), { ...NO_IMAGE, image_path: other.imagePath })
    assert.deepEqual(before.get(without.id), NO_IMAGE)
    assert.deepEqual(before.get(uncovered.id), NO_IMAGE)

    await migration('run')

    for (const [vivarium, photo, authorId, takenOn, framing] of [
      [framed, cover, paris.id, '2025-03-15', { x: 0.4, y: 0.6, height: 0.5, photoRatio: 1.5 }],
      [unframed, other, honolulu.id, '2025-03-14', null],
    ] as const) {
      const photos = await photosOf(vivarium)
      assert.lengthOf(photos, 1)
      assert.deepInclude(photos[0].serialize(), {
        id: photo.id,
        authorId,
        caption: null,
        inGallery: true,
        isCover: true,
      })
      assert.equal(photos[0].takenOn.toISODate(), takenOn)
      assert.equal(photos[0].createdAt.toMillis(), sentAt.toMillis())
      assert.deepEqual(photos[0].framing, framing)
      assert.equal(photos[0].imagePath, photo.imagePath)
    }
    assert.lengthOf(await Photo.all(), 2)
    assert.deepEqual([await filesOf(framed), await filesOf(unframed)], files)
  })
})
