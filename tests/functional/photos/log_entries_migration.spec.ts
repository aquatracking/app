import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { storeEntry, vivariumWithLog } from '#tests/helpers/log'
import { migration, rollbackFrom } from '#tests/helpers/migrations'
import { FRAMING, storeCover, storePhoto } from '#tests/helpers/photos'

/**
 * The migration that attaches photos to the entries of the log
 * (docs/features/23-log-photos.md), cancelled and replayed.
 */

const MIGRATION = '1798496832667_add_log_entry_to_photos_table'

/**
 * The photos by SQL: the models only know the columns after the migration.
 */
function rows(): Promise<Record<string, unknown>[]> {
  return db.from('photos').orderBy('id')
}

test.group('Photos of the log: migration', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  /**
   * Whatever the result, the other tests find every migration run.
   */
  group.each.teardown(() => migration('run'))
  group.teardown(() => testUtils.db().seed())

  test('LPH-20 the rollback keeps the attached photos in their vivarium and their state, and the migration keeps every photo, without entry', async ({
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    await storeCover(vivarium, { logEntryId: entry.id, authorId: user.id, ...FRAMING })
    await storePhoto(vivarium, { logEntryId: entry.id, inGallery: false, caption: 'Algae' })
    await storePhoto(vivarium)
    const before = await rows()
    assert.deepEqual(
      before.map((row) => row.log_entry_id),
      [entry.id, entry.id, null]
    )
    const unattached = before.map(({ log_entry_id: _, ...row }) => row)

    await rollbackFrom(MIGRATION)
    assert.deepEqual(await rows(), unattached)

    await migration('run')
    assert.deepEqual(
      await rows(),
      unattached.map((row) => ({ ...row, log_entry_id: null }))
    )
  })
})
