import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import PlannedEntry from '#models/planned_entry'
import type Inhabitant from '#models/inhabitant'
import testUtils from '@adonisjs/core/services/test_utils'
import { fieldErrors } from '#tests/helpers/responses'
import { storePlanned } from '#tests/helpers/routine'
import { deleteEntry, postEntry, vivariumWithLog } from '#tests/helpers/log'
import {
  countOf,
  movementForm,
  movementsOf,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * A local date ("YYYY-MM-DD") some days from today, in the time zone of
 * the user.
 */
function inDays(user: User, days: number) {
  return DateTime.now().setZone(user.timezone).plus({ days }).toISODate()!
}

/**
 * A planned inhabitant: a card without entry, and its arrival planned.
 */
async function plannedInhabitant(
  vivarium: Vivarium,
  planned: Partial<Pick<PlannedEntry, 'movement' | 'quantity' | 'comment' | 'instructions'>> = {},
  card: Partial<Pick<Inhabitant, 'kind'>> & { species?: string } = {},
  dueOn?: string
) {
  const inhabitant = await storeInhabitant(vivarium, { species: 'Blue neon', ...card })
  const entry = await storePlanned(
    vivarium,
    {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'arrival',
      quantity: 10,
      ...(planned as Record<string, never>),
    },
    dueOn
  )
  return { inhabitant, entry }
}

/**
 * Completing the arrival or the birth planned of an inhabitant
 * (docs/features/18-planned-inhabitants.md, "Arrivée" and "Arrivée
 * partielle").
 */
test.group('Planned inhabitants: completion', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('PLI-5 "Done" with the planned quantity creates the arrival, deletes the planned entry and makes the inhabitant current; without quantity it is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { inhabitant, entry } = await plannedInhabitant(vivarium)

    const withoutQuantity = await postEntry(client, user, vivarium, {
      ...movementForm(inhabitant, 'arrival', null),
      plannedEntryId: entry.id,
    })
    assert.deepEqual(fieldErrors(withoutQuantity, 'quantity'), ['This field is required'])
    assert.deepEqual(await movementsOf(inhabitant), [])
    assert.isNotNull(await PlannedEntry.find(entry.id))

    const done = await postEntry(client, user, vivarium, {
      ...movementForm(inhabitant, 'arrival', 10),
      plannedEntryId: entry.id,
    })
    done.assertFlashMessage('notification', {
      type: 'success',
      message: 'Entry added to the log.',
    })
    assert.deepEqual(await movementsOf(inhabitant), ['2026-01-20T18:00:00Z arrival 10'])
    assert.isNull(await PlannedEntry.find(entry.id))
    assert.deepEqual(await countOf(vivarium, inhabitant), { count: 10, former: false })
  })

  test('PLI-6 a partial arrival on a planned inhabitant leaves the difference planned with its date, comment and instructions; a larger one deletes it; deleting the arrival keeps the difference', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const dueOn = inDays(user, 3)
    const { inhabitant, entry } = await plannedInhabitant(
      vivarium,
      { comment: 'Ordered from the shop', instructions: 'Acclimate slowly' },
      {},
      dueOn
    )

    const partial = await postEntry(client, user, vivarium, {
      ...movementForm(inhabitant, 'arrival', 6),
      plannedEntryId: entry.id,
    })
    partial.assertFlashMessage('notification', {
      type: 'success',
      message: 'Entry added to the log. 4 remain planned.',
    })
    await entry.refresh()
    assert.include(entry.serialize(), {
      quantity: 4,
      comment: 'Ordered from the shop',
      instructions: 'Acclimate slowly',
    })
    assert.equal(entry.dueOn!.toISODate(), dueOn)
    assert.deepEqual(await countOf(vivarium, inhabitant), { count: 6, former: false })

    const [arrival] = await LogEntry.query().where('inhabitant_id', inhabitant.id)
    const deleted = await deleteEntry(client, user, vivarium, arrival.id)
    deleted.assertStatus(303)
    await entry.refresh()
    assert.equal(entry.quantity, 4)

    const larger = await postEntry(client, user, vivarium, {
      ...movementForm(inhabitant, 'arrival', 12),
      plannedEntryId: entry.id,
    })
    larger.assertFlashMessage('notification', {
      type: 'success',
      message: 'Entry added to the log.',
    })
    assert.isNull(await PlannedEntry.find(entry.id))
  })

  test('PLI-6 the same rule applies to a planned arrival of a current inhabitant, by "Done" and by the "Completes" field of the log', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 12)

    for (const from of [{}, { activity: 'tab=log' }] as Record<string, string>[]) {
      const entry = await storePlanned(vivarium, {
        category: 'inhabitants',
        inhabitantId: neons.id,
        movement: 'arrival',
        quantity: 5,
      })
      const partial = await postEntry(client, user, vivarium, {
        ...movementForm(neons, 'arrival', 2),
        plannedEntryId: entry.id,
        ...from,
      })
      partial.assertFlashMessage('notification', {
        type: 'success',
        message: 'Entry added to the log. 3 remain planned.',
      })
      await entry.refresh()
      assert.equal(entry.quantity, 3)

      const rest = await postEntry(client, user, vivarium, {
        ...movementForm(neons, 'arrival', 4),
        plannedEntryId: entry.id,
        ...from,
      })
      rest.assertFlashMessage('notification', {
        type: 'success',
        message: 'Entry added to the log.',
      })
      assert.isNull(await PlannedEntry.find(entry.id))
    }
    assert.deepEqual(await countOf(vivarium, neons), { count: 24, former: false })
  })

  test('PLI-7 a planned arrival without quantity, a planned birth of 20 completed by a birth of 8 and a planned arrival of 10 completed by a birth of 3 are each deleted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    for (const [planned, movement, quantity] of [
      [{ quantity: null }, 'arrival', 3],
      [{ movement: 'birth', quantity: 20 }, 'birth', 8],
      [{ quantity: 10 }, 'birth', 3],
    ] as const) {
      const { inhabitant, entry } = await plannedInhabitant(vivarium, planned, {
        species: `Species ${movement} ${quantity}`,
      })
      const done = await postEntry(client, user, vivarium, {
        ...movementForm(inhabitant, movement, quantity),
        plannedEntryId: entry.id,
      })
      done.assertFlashMessage('notification', {
        type: 'success',
        message: 'Entry added to the log.',
      })
      assert.isNull(await PlannedEntry.find(entry.id), JSON.stringify(planned))
      assert.deepEqual(await countOf(vivarium, inhabitant), { count: quantity, former: false })
    }
  })

  test('PLI-8 a death, a removal or a count on a planned inhabitant are refused on the movement; a birth makes fauna current and is refused for flora', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { inhabitant } = await plannedInhabitant(vivarium)

    for (const movement of ['death', 'removal', 'census'] as const) {
      const refused = await postEntry(client, user, vivarium, movementForm(inhabitant, movement, 2))
      assert.deepEqual(
        fieldErrors(refused, 'movement'),
        ['This inhabitant has not arrived yet: record its arrival or its birth'],
        movement
      )
    }
    assert.deepEqual(await movementsOf(inhabitant), [])

    const birth = await postEntry(client, user, vivarium, movementForm(inhabitant, 'birth', 4))
    birth.assertStatus(302)
    assert.deepEqual(await countOf(vivarium, inhabitant), { count: 4, former: false })

    const { inhabitant: plant } = await plannedInhabitant(
      vivarium,
      {},
      { species: 'Anubias', kind: 'flora' }
    )
    const refused = await postEntry(client, user, vivarium, movementForm(plant, 'birth', 4))
    assert.deepEqual(fieldErrors(refused, 'movement'), [
      'A plant is not born: record its cuttings with a count',
    ])
    assert.deepEqual(await movementsOf(plant), [])
  })
})
