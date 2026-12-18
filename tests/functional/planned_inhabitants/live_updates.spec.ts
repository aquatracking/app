import { test } from '@japa/runner'
import Inhabitant from '#models/inhabitant'
import PlannedEntry from '#models/planned_entry'
import testUtils from '@adonisjs/core/services/test_utils'
import { postEntry, vivariumWithLog } from '#tests/helpers/log'
import { plannedUrl, sendForm } from '#tests/helpers/routine'
import { fakeEvents, restoreEvents } from '#tests/helpers/live_updates'
import { movementForm, populationUrl, postInhabitant } from '#tests/helpers/population'

/**
 * The events of planned inhabitants (docs/features/18-planned-inhabitants.md,
 * "Mises à jour en direct"), each emitted once its transaction is
 * committed (ADR 0014).
 */
test.group('Planned inhabitants: live updates', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.teardown(() => restoreEvents())

  test('PLI-24 planning emits InhabitantCreated and PlannedEntryCreated, a partial arrival only LogEntryRecorded, a drop that deletes the card PlannedEntryDropped and InhabitantDeleted; a refused write emits nothing', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const events = fakeEvents()
    const plan = (species: string) =>
      postInhabitant(client, user, vivarium, {
        planned: true,
        species,
        kind: 'fauna',
        counted: true,
        quantity: 10,
      })

    const planned = await plan('Blue neon')
    planned.assertHeader('location', populationUrl(vivarium))
    assert.deepEqual(events.emitted(), [
      `InhabitantCreated ${vivarium.name}`,
      `PlannedEntryCreated ${vivarium.name}`,
    ])
    events.flush()

    const neons = await Inhabitant.findByOrFail('species', 'Blue neon')
    const arrival = await PlannedEntry.findByOrFail('inhabitant_id', neons.id)
    await postEntry(client, user, vivarium, {
      ...movementForm(neons, 'arrival', 6),
      plannedEntryId: arrival.id,
    })
    assert.deepEqual(events.emitted(), [`LogEntryRecorded ${vivarium.name}`])
    events.flush()

    await plan('Cardinal')
    events.flush()
    const cardinals = await Inhabitant.findByOrFail('species', 'Cardinal')
    const expected = await PlannedEntry.findByOrFail('inhabitant_id', cardinals.id)
    await sendForm(client, user, 'delete', plannedUrl(vivarium, expected))
    assert.isNull(await Inhabitant.find(cardinals.id))
    assert.deepEqual(events.emitted(), [
      `PlannedEntryDropped ${vivarium.name}`,
      `InhabitantDeleted ${vivarium.name}`,
    ])
    events.flush()

    await plan('Rasbora')
    const rasboras = await Inhabitant.findByOrFail('species', 'Rasbora')
    const rasborasArrival = await PlannedEntry.findByOrFail('inhabitant_id', rasboras.id)
    events.flush()
    await plan('blue neon')
    await postEntry(client, user, vivarium, movementForm(neons, 'death', 20))
    await postEntry(client, user, vivarium, movementForm(rasboras, 'death', 1))
    await sendForm(client, user, 'put', plannedUrl(vivarium, rasborasArrival), {
      category: 'note',
      comment: 'Elsewhere',
    })
    assert.deepEqual(events.emitted(), [])
  })
})
