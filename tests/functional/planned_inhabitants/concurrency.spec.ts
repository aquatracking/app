import { test } from '@japa/runner'
import Inhabitant from '#models/inhabitant'
import db from '@adonisjs/lucid/services/db'
import PlannedEntry from '#models/planned_entry'
import VivariumMember from '#models/vivarium_member'
import type { ApiResponse } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { fieldErrors } from '#tests/helpers/responses'
import { waitForLockWaiters } from '#tests/helpers/locks'
import { postEntry, vivariumWithLog } from '#tests/helpers/log'
import { plannedUrl, sendForm, storePlanned } from '#tests/helpers/routine'
import { movementForm, movementsOf, storeInhabitant } from '#tests/helpers/population'

/**
 * Sends the requests one after the other while a transaction holds the
 * row of the table locked, each once the previous one waits for it, then
 * releases it: they take the lock in the order they were sent.
 */
async function inOrder(table: string, id: string, requests: (() => PromiseLike<ApiResponse>)[]) {
  const blocker = await db.transaction()
  try {
    await blocker.rawQuery(`select id from ${table} where id = ? for update`, [id])
    const sent: Promise<ApiResponse>[] = []
    for (const [index, request] of requests.entries()) {
      /**
       * A request of the API client is sent once awaited.
       */
      sent.push(Promise.resolve(request()))
      await waitForLockWaiters(index + 1)
    }
    await blocker.commit()
    return await Promise.all(sent)
  } finally {
    if (!blocker.isCompleted) {
      await blocker.rollback()
    }
  }
}

/**
 * Completing and dropping the arrival planned of an inhabitant on several
 * connections (docs/features/18-planned-inhabitants.md, "Concurrence").
 * The database is emptied by truncation rather than rolled back, as a
 * global transaction would merge the connections into one
 * (docs/architecture.md); the measure type catalog is seeded again for
 * the other groups.
 */
test.group('Planned inhabitants on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.teardown(() => testUtils.db().seed())

  test('PLI-9 two arrivals of 6 sent at the same time on a planned arrival of 10: the first leaves 4, the second reads 4 under lock and deletes it', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Blue neon' })
    const entry = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'arrival',
      quantity: 10,
    })
    const arrival = (occurredAt: string) => () =>
      postEntry(client, user, vivarium, {
        ...movementForm(inhabitant, 'arrival', 6, occurredAt),
        plannedEntryId: entry.id,
      })

    const responses = await inOrder('planned_entries', entry.id, [
      arrival('2026-01-20T18:00'),
      arrival('2026-01-21T18:00'),
    ])

    assert.deepEqual(
      responses.map((response) => response.flashMessages().notification),
      [
        { type: 'success', message: 'Entry added to the log. 4 remain planned.' },
        { type: 'success', message: 'Entry added to the log.' },
      ]
    )
    assert.deepEqual(await movementsOf(inhabitant), [
      '2026-01-20T18:00:00Z arrival 6',
      '2026-01-21T18:00:00Z arrival 6',
    ])
    assert.isNull(await PlannedEntry.find(entry.id))
  })

  test(
    'PLI-12 a member drops the last planned arrival while an entry is recorded on the inhabitant: either the entry is saved and the card kept, or it is refused with "inhabitant not found"'
  )
    .with(['drop first', 'entry first'] as const)
    .run(async ({ client, assert }, order) => {
      const { user, vivarium } = await vivariumWithLog()
      const member = await UserFactory.create()
      await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
      const inhabitant = await storeInhabitant(vivarium, { species: 'Blue neon' })
      const entry = await storePlanned(vivarium, {
        category: 'inhabitants',
        inhabitantId: inhabitant.id,
        movement: 'arrival',
        quantity: 10,
      })
      const drop = () => sendForm(client, member, 'delete', plannedUrl(vivarium, entry))
      const arrival = () =>
        postEntry(client, user, vivarium, movementForm(inhabitant, 'arrival', 6))

      const responses = await inOrder(
        'inhabitants',
        inhabitant.id,
        order === 'drop first' ? [drop, arrival] : [arrival, drop]
      )
      const [dropped, recorded] = order === 'drop first' ? responses : responses.toReversed()

      dropped.assertStatus(303)
      recorded.assertStatus(302)
      assert.isNull(await PlannedEntry.find(entry.id))
      if (order === 'drop first') {
        assert.deepEqual(fieldErrors(recorded, 'inhabitantId'), [
          'Choose an inhabitant of this tank: this one no longer exists.',
        ])
        assert.isNull(await Inhabitant.find(inhabitant.id))
      } else {
        assert.deepEqual(fieldErrors(recorded, 'inhabitantId'), [])
        assert.deepEqual(await movementsOf(inhabitant), ['2026-01-20T18:00:00Z arrival 6'])
        assert.isNotNull(await Inhabitant.find(inhabitant.id))
      }
    })
})
