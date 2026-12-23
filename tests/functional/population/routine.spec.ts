import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import LogEntry from '#models/log_entry'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import testUtils from '@adonisjs/core/services/test_utils'
import { preselectCompletion } from '#helpers/completion'
import { fieldErrors } from '#tests/helpers/responses'
import { postEntry, reloadedProp, vivariumWithLog } from '#tests/helpers/log'
import { plannedUrl, sendForm, tasksUrl, todoProps, todoUrl } from '#tests/helpers/routine'
import {
  movementForm,
  movementsOf,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * Every month from today: a recurrence does not start in the past.
 */
const MONTHLY = {
  frequency: 'month',
  interval: 1,
  monthDay: 1,
  startsOn: DateTime.utc().toISODate(),
}

/**
 * The category "inhabitants" in the routine
 * (docs/features/17-population.md, "Ajouts à la feature 15").
 */
test.group('Population: routine', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  async function tank() {
    const { user, vivarium } = await vivariumWithLog()
    const shrimps = await storeInhabitant(vivarium, { species: 'Shrimp', counted: false })
    await storeMovement(shrimps, '2026-01-01T18:00:00Z', 'arrival', 30)
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-01T18:00:00Z', 'arrival', 12)
    return { user, vivarium, shrimps, neons }
  }

  test('POP-30 a monthly count of the shrimps is saved with its inhabitant, titled "Count · Shrimp", and "Done" creates a count linked to it', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, shrimps } = await tank()

    const saved = await sendForm(client, user, 'post', tasksUrl(vivarium), {
      category: 'inhabitants',
      inhabitantId: shrimps.id,
      movement: 'census',
      ...MONTHLY,
    })
    saved.assertStatus(302)
    const task = await RecurringTask.findByOrFail('vivarium_id', vivarium.id)
    assert.include(task.serialize(), {
      inhabitantId: shrimps.id,
      movement: 'census',
      quantity: null,
    })
    const props = await todoProps(client, user, vivarium, '?tab=routine')
    assert.deepEqual(
      (props.recurringTasks as { title: string }[]).map(({ title }) => title),
      ['Count · Shrimp']
    )

    const done = await postEntry(client, user, vivarium, {
      ...movementForm(shrimps, 'census', 40),
      recurringTaskId: task.id,
    })
    done.assertStatus(302)
    const entry = await LogEntry.query().where('movement', 'census').firstOrFail()
    assert.include(entry.serialize(), {
      inhabitantId: shrimps.id,
      quantity: 40,
      recurringTaskId: task.id,
    })
  })

  test('POP-30 a planned arrival of 5 neons is done as an arrival of 5', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, neons } = await tank()

    await sendForm(client, user, 'post', plannedUrl(vivarium), {
      category: 'inhabitants',
      inhabitantId: neons.id,
      movement: 'arrival',
      quantity: '5',
    })
    const planned = await PlannedEntry.findByOrFail('vivarium_id', vivarium.id)
    assert.include(planned.serialize(), {
      inhabitantId: neons.id,
      movement: 'arrival',
      quantity: 5,
    })

    const done = await postEntry(client, user, vivarium, {
      ...movementForm(neons, 'arrival', 5),
      plannedEntryId: planned.id,
    })
    done.assertStatus(302)
    assert.isNull(await PlannedEntry.find(planned.id))
    assert.deepEqual(await movementsOf(neons), [
      '2026-01-01T18:00:00Z arrival 12',
      '2026-01-20T18:00:00Z arrival 5',
    ])
  })

  test('POP-30 a template with an inhabitant of another vivarium or a birth for flora is refused, as an entry of the shrimp task about the neons', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, shrimps, neons } = await tank()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const foreign = await storeInhabitant(other, { species: 'Guppy' })
    const moss = await storeInhabitant(vivarium, { species: 'Moss', kind: 'flora' })

    const ofOther = await sendForm(client, user, 'post', tasksUrl(vivarium), {
      category: 'inhabitants',
      inhabitantId: foreign.id,
      ...MONTHLY,
    })
    const plannedOfOther = await sendForm(client, user, 'post', plannedUrl(vivarium), {
      category: 'inhabitants',
      inhabitantId: foreign.id,
    })
    const floraBirth = await sendForm(client, user, 'post', plannedUrl(vivarium), {
      category: 'inhabitants',
      inhabitantId: moss.id,
      movement: 'birth',
    })
    assert.isNotEmpty(fieldErrors(ofOther, 'inhabitantId'))
    assert.isNotEmpty(fieldErrors(plannedOfOther, 'inhabitantId'))
    assert.deepEqual(fieldErrors(floraBirth, 'movement'), [
      'A plant is not born: record its cuttings with a count',
    ])
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 0)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 0)

    const task = await RecurringTask.create({
      vivariumId: vivarium.id,
      category: 'inhabitants',
      inhabitantId: shrimps.id,
      movement: 'census',
      frequency: 'month',
      interval: 1,
      monthDay: 1,
      startsOn: DateTime.fromISO('2026-01-01', { zone: 'utc' }),
    })
    const mismatch = await postEntry(client, user, vivarium, {
      ...movementForm(neons, 'census', 12),
      recurringTaskId: task.id,
    })
    assert.deepEqual(fieldErrors(mismatch, 'recurringTaskId'), [
      'This task or planned entry is about another inhabitant.',
    ])
    assert.lengthOf(await movementsOf(neons), 1)
  })

  test('POP-30 a count of the neons preselects the only "Count" task without inhabitant', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, shrimps, neons } = await tank()
    for (const inhabitantId of [shrimps.id, undefined]) {
      await sendForm(client, user, 'post', tasksUrl(vivarium), {
        category: 'inhabitants',
        inhabitantId,
        movement: 'census',
        ...MONTHLY,
      })
    }
    const free = await RecurringTask.query().whereNull('inhabitant_id').firstOrFail()
    const options = await reloadedProp<
      {
        id: string
        task: string | null
        productName: string | null
        inhabitantId: string | null
        movement: string | null
        ended: boolean
      }[]
    >(client, user, todoUrl(vivarium), 'todo/index', 'recurringTaskOptions')

    const preselect = (inhabitantId: string, movement: string) =>
      preselectCompletion({
        category: 'inhabitants',
        tasks: options,
        planned: [],
        task: '',
        productName: '',
        inhabitantId,
        movement,
      })
    assert.deepEqual(preselect(neons.id, 'census'), { kind: 'recurring', id: free.id })
    const ofShrimps = await RecurringTask.query().where('inhabitant_id', shrimps.id).firstOrFail()
    assert.deepEqual(preselect(shrimps.id, 'census'), { kind: 'recurring', id: ofShrimps.id })
    assert.isNull(preselect(neons.id, 'death'))
  })
})
