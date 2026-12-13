import { test } from '@japa/runner'
import Inhabitant from '#models/inhabitant'
import db from '@adonisjs/lucid/services/db'
import type { ApiResponse } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { fieldErrors } from '#tests/helpers/responses'
import { waitForLockWaiters } from '#tests/helpers/locks'
import { sendDuringArchiving } from '#tests/helpers/vivariums'
import { postEntry, vivariumWithLog } from '#tests/helpers/log'
import {
  deleteInhabitant,
  movementForm,
  movementsOf,
  newInhabitant,
  postInhabitant,
  putInhabitant,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * Writes of the population on several connections
 * (docs/features/17-population.md, "Concurrence"). The database is
 * emptied by truncation rather than rolled back, as a global transaction
 * would merge the connections into one (docs/architecture.md). The
 * truncation also empties the measure type catalog, seeded again for the
 * other groups.
 */
test.group('Population on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.teardown(() => testUtils.db().seed())

  test('POP-12 two deaths of 4 sent at the same time on 5 neons: one is saved, the other refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)

    /**
     * The lock on the inhabitant holds both deaths until both wait on it.
     */
    const blocker = await db.transaction()
    let responses: ApiResponse[]
    try {
      await blocker.rawQuery('select id from inhabitants where id = ? for update', [inhabitant.id])
      const deaths = Promise.all(
        ['2026-01-11T18:00', '2026-01-12T18:00'].map((occurredAt) =>
          postEntry(client, user, vivarium, movementForm(inhabitant, 'death', 4, occurredAt))
        )
      )
      await waitForLockWaiters(2)
      await blocker.commit()
      responses = await deaths
    } finally {
      if (!blocker.isCompleted) {
        await blocker.rollback()
      }
    }

    const movements = await movementsOf(inhabitant)
    assert.lengthOf(movements, 2)
    assert.match(movements[1], /death 4$/)
    assert.sameMembers(
      responses.map((response) => fieldErrors(response, 'quantity').length),
      [0, 1]
    )
  })

  test('POP-33 a {$self} sent while the vivarium is archived is refused once the archiving is done')
    .with([
      'creation of an inhabitant',
      'edit of a card',
      'deletion of an inhabitant',
      'movement',
    ] as const)
    .run(async ({ client, assert }, action) => {
      const { user, vivarium } = await vivariumWithLog()
      const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
      const alone = await storeInhabitant(vivarium, { species: 'Alone' })
      await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)

      const response = await sendDuringArchiving(vivarium, () => {
        switch (action) {
          case 'creation of an inhabitant':
            return postInhabitant(client, user, vivarium, newInhabitant({ species: 'Guppy' }))
          case 'edit of a card':
            return putInhabitant(client, user, vivarium, inhabitant, { species: 'Cardinal' })
          case 'deletion of an inhabitant':
            return deleteInhabitant(client, user, vivarium, alone)
          case 'movement':
            return postEntry(client, user, vivarium, movementForm(inhabitant, 'death', 1))
        }
      })

      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'This tank is archived: unarchive it to change it.',
      })
      const kept = await Inhabitant.query().where('vivarium_id', vivarium.id).orderBy('species')
      assert.deepEqual(
        kept.map(({ species }) => species),
        ['Alone', 'Neon tetra']
      )
      assert.lengthOf(await movementsOf(inhabitant), 1)
    })
})
