import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { sendDuringArchiving } from '#tests/helpers/vivariums'
import {
  deleteEntry,
  entriesOf,
  postEntry,
  putEntry,
  storeEntry,
  vivariumWithLog,
} from '#tests/helpers/log'

/**
 * Changes of the log that overlap the archiving of the vivarium, on
 * several connections (docs/features/13-log.md). The database is emptied
 * by truncation rather than rolled back, as a global transaction would
 * merge the connections into one (docs/architecture.md). The truncation
 * also empties the measure type catalog, seeded again for the other
 * groups.
 */
test.group('Log on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.teardown(() => testUtils.db().seed())

  test(
    'LOG-24 an entry {$self} sent while the vivarium is archived is refused once the archiving is done'
  )
    .with(['creation', 'edit', 'deletion'] as const)
    .run(async ({ client, assert }, action) => {
      const { user, vivarium } = await vivariumWithLog()
      const entry = await storeEntry(vivarium, user, 'note', '2026-01-15T18:00:00Z', {
        comment: 'Cloudy water',
      })
      const note = { category: 'note', occurredAt: '2026-01-15T18:00', comment: 'Changed' }

      const response = await sendDuringArchiving(vivarium, () => {
        switch (action) {
          case 'creation':
            return postEntry(client, user, vivarium, note)
          case 'edit':
            return putEntry(client, user, vivarium, entry.id, note)
          case 'deletion':
            return deleteEntry(client, user, vivarium, entry.id)
        }
      })

      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'This tank is archived: unarchive it to change it.',
      })
      assert.deepEqual(await entriesOf(vivarium), [
        '2026-01-15T18:00:00Z note comment=Cloudy water',
      ])
    })
})
