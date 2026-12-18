import { test } from '@japa/runner'
import type User from '#models/user'
import Inhabitant from '#models/inhabitant'
import type Vivarium from '#models/vivarium'
import PlannedEntry from '#models/planned_entry'
import VivariumMember from '#models/vivarium_member'
import type { ApiClient } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { vivariumWithLog } from '#tests/helpers/log'
import { plannedUrl, sendForm, storePlanned, storeTask, todoProps } from '#tests/helpers/routine'
import { populationUrl, storeInhabitant, storeMovement } from '#tests/helpers/population'

/**
 * Whether dropping each planned entry would delete the card of its
 * inhabitant, by id, as the page "To do" and the population receive it.
 */
async function warnings(client: ApiClient, user: User, vivarium: Vivarium) {
  const props = await todoProps(client, user, vivarium)
  const todo = props.plannedEntries as {
    id: string
    dropDeletesInhabitant: boolean
  }[]
  const population = await client.get(populationUrl(vivarium)).withInertia().loginAs(user)
  const planned = population.inertiaProps.planned as {
    entry: { id: string; dropDeletesInhabitant: boolean } | null
  }[]
  const fromTodo = Object.fromEntries(todo.map((one) => [one.id, one.dropDeletesInhabitant]))
  const fromPopulation = Object.fromEntries(
    planned.flatMap(({ entry }) => (entry ? [[entry.id, entry.dropDeletesInhabitant]] : []))
  )
  return { fromTodo, fromPopulation }
}

/**
 * Drops a planned entry, from the page of its inhabitant.
 */
function drop(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  entry: { id: string },
  inhabitant: { id: string }
) {
  return sendForm(
    client,
    user,
    'delete',
    `${plannedUrl(vivarium, entry)}?from=inhabitant&inhabitant=${inhabitant.id}`,
    {},
    populationUrl(vivarium, inhabitant)
  )
}

function arrivalOf(vivarium: Vivarium, inhabitant: { id: string }) {
  return storePlanned(vivarium, {
    category: 'inhabitants',
    inhabitantId: inhabitant.id,
    movement: 'arrival',
    quantity: 10,
  })
}

/**
 * Dropping the arrival planned of an inhabitant
 * (docs/features/18-planned-inhabitants.md, "Renoncer").
 */
test.group('Planned inhabitants: drop', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('PLI-10 dropping the only planned arrival of a planned inhabitant deletes its card, announced to the pages; with two, dropping one keeps it without warning', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const alone = await storeInhabitant(vivarium, { species: 'Blue neon' })
    const only = await arrivalOf(vivarium, alone)
    const twice = await storeInhabitant(vivarium, { species: 'Cardinal' })
    const first = await arrivalOf(vivarium, twice)
    const second = await arrivalOf(vivarium, twice)

    assert.deepEqual(await warnings(client, user, vivarium), {
      fromTodo: { [only.id]: true, [first.id]: false, [second.id]: false },
      fromPopulation: { [only.id]: true, [first.id]: false, [second.id]: false },
    })

    const dropped = await sendForm(client, user, 'delete', plannedUrl(vivarium, only))
    dropped.assertStatus(303)
    assert.isNull(await PlannedEntry.find(only.id))
    assert.isNull(await Inhabitant.find(alone.id))

    await sendForm(client, user, 'delete', plannedUrl(vivarium, first))
    assert.isNull(await PlannedEntry.find(first.id))
    assert.isNotNull(await Inhabitant.find(twice.id))
    const after = await warnings(client, user, vivarium)
    assert.deepEqual(after.fromTodo, { [second.id]: true })
  })

  test('PLI-11 dropping the planned arrival of a current inhabitant, or of one a recurring task still names, keeps its card without warning; so does a member dropping the only planned count of a former one', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumWithLog()
    const current = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(current, '2026-01-10T18:00:00Z', 'arrival', 12)
    const ofCurrent = await arrivalOf(vivarium, current)
    const named = await storeInhabitant(vivarium, { species: 'Cardinal' })
    await storeTask(
      vivarium,
      { category: 'inhabitants', inhabitantId: named.id, movement: 'census' },
      { frequency: 'day', startsOn: '2026-01-01' }
    )
    const ofNamed = await arrivalOf(vivarium, named)
    const former = await storeInhabitant(vivarium, { species: 'Guppy' })
    const count = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: former.id,
      movement: 'census',
    })
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })

    const seen = await warnings(client, member, vivarium)
    assert.deepEqual(seen.fromTodo, {
      [ofCurrent.id]: false,
      [ofNamed.id]: false,
      [count.id]: false,
    })

    for (const [entry, inhabitant] of [
      [ofCurrent, current],
      [ofNamed, named],
      [count, former],
    ] as const) {
      const response = await drop(client, member, vivarium, entry, inhabitant)
      response.assertHeader('location', populationUrl(vivarium, inhabitant))
      assert.isNull(await PlannedEntry.find(entry.id))
      assert.isNotNull(await Inhabitant.find(inhabitant.id))
    }
  })

  test('PLI-12 a member drops the last planned arrival of a planned inhabitant: its card is deleted', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Blue neon' })
    const entry = await arrivalOf(vivarium, inhabitant)
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })

    const response = await sendForm(client, member, 'delete', plannedUrl(vivarium, entry))

    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'Planned entry dropped.',
    })
    assert.isNull(await Inhabitant.find(inhabitant.id))
  })

  test('PLI-13 dropping from the page of a planned inhabitant whose card is deleted goes back to the population; otherwise to the page it came from', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Blue neon' })
    const first = await arrivalOf(vivarium, inhabitant)
    const last = await arrivalOf(vivarium, inhabitant)

    const kept = await drop(client, user, vivarium, first, inhabitant)
    kept.assertHeader('location', populationUrl(vivarium, inhabitant))

    const deleted = await drop(client, user, vivarium, last, inhabitant)
    deleted.assertHeader('location', populationUrl(vivarium))
    assert.isNull(await Inhabitant.find(inhabitant.id))

    const other = await storeInhabitant(vivarium, { species: 'Cardinal' })
    const fromTodo = await sendForm(
      client,
      user,
      'delete',
      plannedUrl(vivarium, await arrivalOf(vivarium, other))
    )
    fromTodo.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
    assert.isNull(await Inhabitant.find(other.id))
  })
})
