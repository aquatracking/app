import { test } from '@japa/runner'
import Photo from '#models/photo'
import LogEntry from '#models/log_entry'
import drive from '@adonisjs/drive/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { sendWhileLocked } from '#tests/helpers/locks'
import { sendDuringArchiving } from '#tests/helpers/vivariums'
import { deleteEntry, storeEntry, vivariumWithLog } from '#tests/helpers/log'
import {
  changePhoto,
  filesOf,
  photosOf,
  sendPhoto,
  storePhoto,
  webp,
  writeFiles,
} from '#tests/helpers/photos'

/**
 * Photos of the entries of the log on several connections
 * (docs/features/23-log-photos.md). The database is emptied by truncation
 * rather than rolled back, as a global transaction would merge the
 * connections into one (docs/architecture.md).
 */
test.group('Photos of the log on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  group.teardown(() => testUtils.db().seed())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })

  test('LPH-2 two photos sent at the same time to an entry of 9 leave 10', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    for (let index = 0; index < 9; index++) {
      await storePhoto(vivarium, { logEntryId: entry.id, inGallery: false })
    }
    const image = await webp()
    const send = () => sendPhoto(client, user, vivarium, image, { logEntryId: entry.id })

    const responses = await sendWhileLocked('log_entries', entry.id, [send, send])

    assert.sameMembers(
      responses.map((response) => response.status()),
      [201, 422]
    )
    assert.lengthOf(await photosOf(vivarium), 10)
    assert.lengthOf(await filesOf(vivarium), 2)
  })

  test(
    'LPH-18 a photo put in the gallery while its entry is deleted is kept or deleted with its files: {$self} first'
  )
    .with(['gallery', 'deletion'] as const)
    .run(async ({ client, assert }, first) => {
      const { user, vivarium } = await vivariumWithLog()
      const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
      const photo = await writeFiles(
        await storePhoto(vivarium, { logEntryId: entry.id, inGallery: false })
      )
      const sends = {
        gallery: () =>
          changePhoto(client, user, vivarium, 'put', `/photos/${photo.id}/gallery`, {
            inGallery: true,
          }),
        deletion: () => deleteEntry(client, user, vivarium, entry.id),
      }
      const second = first === 'gallery' ? 'deletion' : 'gallery'

      const responses = await sendWhileLocked('vivariums', vivarium.id, [
        sends[first],
        sends[second],
      ])

      assert.isNull(await LogEntry.find(entry.id))
      const kept = await Photo.find(photo.id)
      if (first === 'gallery') {
        responses[0].assertStatus(303)
        assert.deepInclude(kept!.serialize(), { inGallery: true, logEntryId: null })
        assert.lengthOf(await filesOf(vivarium), 2)
      } else {
        responses[1].assertStatus(404)
        assert.isNull(kept)
        assert.isEmpty(await filesOf(vivarium))
      }
    })

  test('LPH-19 a photo sent while the vivarium is archived is refused in JSON once the archiving is done', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const image = await webp()

    const response = await sendDuringArchiving(vivarium, () =>
      sendPhoto(client, user, vivarium, image, { logEntryId: entry.id })
    )

    response.assertStatus(403)
    response.assertBodyContains({ message: 'This tank is archived: unarchive it to change it.' })
    assert.isEmpty(await photosOf(vivarium))
    assert.isEmpty(await filesOf(vivarium))
  })
})
