import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import Inhabitant from '#models/inhabitant'
import type Vivarium from '#models/vivarium'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { countQueries } from '#tests/helpers/schedule'
import { fieldErrors, renderedPage, textOf } from '#tests/helpers/responses'
import { activityUrl } from '#tests/helpers/activity'
import { deleteEntry, postEntry, reloadedProp, vivariumWithLog } from '#tests/helpers/log'
import { plannedUrl, sendForm, storePlanned, storeTask, tasksUrl } from '#tests/helpers/routine'
import {
  type InhabitantProps,
  inhabitantProps,
  movementForm,
  populationProps,
  populationUrl,
  postInhabitant,
  renderedItems,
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
 * The window "New inhabitant" in "Plan" mode, as it sends it.
 */
function planned(overrides: Record<string, unknown> = {}) {
  return {
    planned: true,
    species: 'Blue neon',
    kind: 'fauna',
    counted: true,
    movement: 'arrival',
    ...overrides,
  }
}

async function plannedOf(inhabitant: { id: string }) {
  return PlannedEntry.query().where('inhabitant_id', inhabitant.id).orderBy('id')
}

/**
 * Planning a new inhabitant (docs/features/18-planned-inhabitants.md,
 * "Prévoir un habitant").
 */
test.group('Planned inhabitants: creation', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('PLI-1 planning an inhabitant creates its card and its planned arrival without log entry; the population shows it in "Planned" and under its group with its number planned, not counted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const guppy = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppy, '2026-01-10T18:00:00Z', 'arrival', 3)
    const dueOn = inDays(user, 2)

    const response = await postInhabitant(
      client,
      user,
      vivarium,
      planned({ quantity: 10, dueOn, instructions: 'Acclimate for half an hour' })
    )

    response.assertStatus(302)
    response.assertHeader('location', populationUrl(vivarium))
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'Entry planned.',
    })
    const inhabitant = await Inhabitant.findByOrFail('species', 'Blue neon')
    assert.include(inhabitant.serialize(), { kind: 'fauna', counted: true, name: null })
    const [entry] = await plannedOf(inhabitant)
    assert.include(entry.serialize(), {
      vivariumId: vivarium.id,
      category: 'inhabitants',
      movement: 'arrival',
      quantity: 10,
      instructions: 'Acclimate for half an hour',
    })
    assert.equal(entry.dueOn!.toISODate(), dueOn)
    assert.lengthOf(await LogEntry.query().where('inhabitant_id', inhabitant.id), 0)

    const page = await client.get(populationUrl(vivarium)).loginAs(user)
    page.assertStatus(200)
    const text = textOf(renderedPage(page))
    assert.include(text, 'Population 1 inhabitant')
    assert.include(text, 'Fauna 1 Blue neon')
    const lines = renderedItems(page, 'data-line')
    assert.lengthOf(lines, 1)
    assert.match(lines[0], /^Arrival · Blue neon · 10 /)
    const day = new Intl.DateTimeFormat('en', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    }).format(new Date(`${dueOn}T00:00:00Z`))
    const inhabitantLines = renderedItems(page, 'data-inhabitant')
    assert.lengthOf(inhabitantLines, 2)
    assert.equal(inhabitantLines[0], `Blue neon Arrival ${day} 10 planned`)
    assert.match(inhabitantLines[1], /^Guppy Since Jan 10(, 2026)? 3$/)
    assert.notInclude(text, 'Former inhabitants')
    const { inhabitants, plannedInhabitants, formerInhabitants } = await populationProps(
      client,
      user,
      vivarium
    )
    assert.deepEqual(
      [...inhabitants, ...formerInhabitants].map(({ displayName }) => displayName),
      ['Guppy']
    )
    assert.deepEqual(
      plannedInhabitants.map(({ displayName }) => displayName),
      ['Blue neon']
    )
  })

  test('PLI-2 planning without quantity nor date is accepted; a birth of flora, a count, a past date, 0 or 100,000 are refused on their field and nothing is created', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    for (const [form, field, message] of [
      [
        planned({ kind: 'flora', species: 'Anubias', movement: 'birth' }),
        'movement',
        'A plant is not born: record its cuttings with a count',
      ],
      [planned({ movement: 'census' }), 'movement', null],
      [planned({ dueOn: inDays(user, -1) }), 'dueOn', null],
      [planned({ quantity: 0 }), 'quantity', null],
      [planned({ quantity: 100_000 }), 'quantity', null],
    ] as const) {
      const refused = await postInhabitant(client, user, vivarium, form)
      refused.assertStatus(302)
      const errors = fieldErrors(refused, field)
      assert.lengthOf(errors, 1, `${field} ${JSON.stringify(form)}`)
      if (message) {
        assert.equal(errors[0], message)
      }
    }
    assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 0)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 0)

    const accepted = await postInhabitant(client, user, vivarium, planned({ movement: undefined }))
    accepted.assertHeader('location', populationUrl(vivarium))
    const inhabitant = await Inhabitant.findByOrFail('species', 'Blue neon')
    const [entry] = await plannedOf(inhabitant)
    assert.include(entry.serialize(), { movement: 'arrival', quantity: null, dueOn: null })
  })

  test('PLI-3 a planned inhabitant takes its displayed name: a second one without name is refused, added or planned; its species is suggested', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    await postInhabitant(client, user, vivarium, planned())

    const added = await postInhabitant(client, user, vivarium, {
      species: 'blue neon',
      kind: 'fauna',
      counted: true,
      movement: 'arrival',
      quantity: 4,
      occurredAt: '2026-01-15T18:00',
    })
    const again = await postInhabitant(client, user, vivarium, planned({ species: 'blue neon' }))

    for (const refused of [added, again]) {
      assert.deepEqual(fieldErrors(refused, 'name'), [
        'Another inhabitant of this tank already has this name: give it a name to tell them apart',
      ])
    }
    assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 1)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 1)
    const suggestions = await reloadedProp<{ species: string }[]>(
      client,
      user,
      populationUrl(vivarium),
      'inhabitants/index',
      'speciesSuggestions'
    )
    assert.deepEqual(
      suggestions.map(({ species }) => species),
      ['Blue neon']
    )
  })

  test('PLI-4 a recurring task, a planned count or a planned entry without movement for a planned inhabitant are refused on the inhabitant; a second planned arrival is accepted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    await postInhabitant(client, user, vivarium, planned({ quantity: 10 }))
    const inhabitant = await Inhabitant.findByOrFail('species', 'Blue neon')
    const message =
      'This inhabitant has not arrived yet: only its arrival or its birth can be planned'

    const task = await sendForm(client, user, 'post', tasksUrl(vivarium), {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'census',
      frequency: 'day',
      interval: 1,
      startsOn: inDays(user, 1),
    })
    const count = await sendForm(client, user, 'post', plannedUrl(vivarium), {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'census',
    })
    const withoutMovement = await sendForm(client, user, 'post', plannedUrl(vivarium), {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
    })
    for (const refused of [task, count, withoutMovement]) {
      assert.deepEqual(fieldErrors(refused, 'inhabitantId'), [message])
    }
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 0)
    assert.lengthOf(await plannedOf(inhabitant), 1)

    const second = await sendForm(client, user, 'post', plannedUrl(vivarium), {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'arrival',
      quantity: '5',
    })
    assert.deepEqual(fieldErrors(second, 'inhabitantId'), [])
    assert.lengthOf(await plannedOf(inhabitant), 2)
  })

  test('PLI-4 editing a recurring task or a planned entry to designate a planned inhabitant is refused on the inhabitant and nothing changes', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    await postInhabitant(client, user, vivarium, planned({ quantity: 10 }))
    const expected = await Inhabitant.findByOrFail('species', 'Blue neon')
    const current = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(current, '2026-01-10T18:00:00Z', 'arrival', 2)
    const message =
      'This inhabitant has not arrived yet: only its arrival or its birth can be planned'
    const task = await storeTask(
      vivarium,
      { category: 'inhabitants', inhabitantId: current.id, movement: 'census' },
      { frequency: 'day', startsOn: inDays(user, 1) }
    )
    const entry = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: current.id,
      movement: 'census',
    })

    const editedTask = await sendForm(client, user, 'put', tasksUrl(vivarium, task), {
      category: 'inhabitants',
      inhabitantId: expected.id,
      movement: 'census',
      frequency: 'day',
      interval: 1,
      startsOn: inDays(user, 1),
    })
    const editedEntry = await sendForm(client, user, 'put', plannedUrl(vivarium, entry), {
      category: 'inhabitants',
      inhabitantId: expected.id,
      movement: 'census',
    })

    for (const refused of [editedTask, editedEntry]) {
      assert.deepEqual(fieldErrors(refused, 'inhabitantId'), [message])
    }
    await task.refresh()
    await entry.refresh()
    assert.equal(task.inhabitantId, current.id)
    assert.equal(entry.inhabitantId, current.id)
  })

  test('PLI-17 the pages with the form of an entry receive the current, planned then former inhabitants, each marked planned or not', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const guppy = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppy, '2026-01-10T18:00:00Z', 'arrival', 2)
    await storeMovement(guppy, '2026-01-11T18:00:00Z', 'death', 2)
    const zebra = await storeInhabitant(vivarium, { species: 'Zebra danio' })
    await storeMovement(zebra, '2026-01-10T18:00:00Z', 'arrival', 3)
    for (const species of ['Rasbora', 'Blue neon']) {
      const expected = await storeInhabitant(vivarium, { species })
      await storePlanned(vivarium, {
        category: 'inhabitants',
        inhabitantId: expected.id,
        movement: 'arrival',
      })
    }

    for (const [url, component] of [
      [`/vivariums/${vivarium.id}`, 'vivariums/show'],
      [activityUrl(vivarium), 'activity/index'],
      [`/vivariums/${vivarium.id}/todo`, 'todo/index'],
      [populationUrl(vivarium), 'inhabitants/index'],
      [populationUrl(vivarium, zebra), 'inhabitants/show'],
      [`/agenda?vivarium=${vivarium.id}`, 'agenda/index'],
    ]) {
      const rendered = await client.get(url).loginAs(user)
      rendered.assertStatus(200)
      const options = await reloadedProp<(InhabitantProps & { planned: boolean })[]>(
        client,
        user,
        url,
        component,
        'inhabitantOptions'
      )
      assert.deepEqual(
        options.map(
          ({ displayName, planned: isPlanned, former }) =>
            `${displayName}${isPlanned ? ' planned' : ''}${former ? ' former' : ''}`
        ),
        ['Zebra danio', 'Blue neon planned', 'Rasbora planned', 'Guppy former'],
        url
      )
    }
  })

  test('PLI-17 the global agenda makes the same number of queries with 1 and 10 planned inhabitants per vivarium, the population with 1 and 10 planned entries', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivariums: Vivarium[] = []
    const plan = async (tank: Vivarium, from: number, to: number) => {
      for (let index = from; index < to; index++) {
        const expected = await storeInhabitant(tank, { species: `Species ${index}` })
        await storePlanned(
          tank,
          { category: 'inhabitants', inhabitantId: expected.id, movement: 'arrival', quantity: 2 },
          inDays(user, index + 1)
        )
      }
    }
    for (let index = 0; index < 3; index++) {
      const { vivarium } = await vivariumWithLog({}, user)
      vivariums.push(vivarium)
      await plan(vivarium, 0, 1)
    }
    const agenda = () => client.get('/agenda').withInertia().loginAs(user)
    const population = () => client.get(populationUrl(vivariums[0])).withInertia().loginAs(user)

    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(agenda)
    const agendaWithOne = await countQueries(agenda)
    const populationWithOne = await countQueries(population)

    for (const tank of vivariums) {
      await plan(tank, 1, 10)
    }

    assert.equal(await countQueries(agenda), agendaWithOne)
    assert.equal(await countQueries(population), populationWithOne)
    const page = await population()
    const props = page.inertiaProps as { planned: unknown[] }
    assert.lengthOf(props.planned, 10)
  })

  test('PLI-19 a current inhabitant whose entries are all deleted while an arrival is planned for it becomes planned', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const response = await postEntry(client, user, vivarium, movementForm(neons, 'arrival', 6))
    response.assertStatus(302)
    await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: neons.id,
      movement: 'arrival',
      quantity: 4,
    })
    const [entry] = await LogEntry.query().where('inhabitant_id', neons.id)
    const before = await inhabitantProps(client, user, vivarium, neons)
    assert.equal(before.inhabitant.count, 6)

    const deleted = await deleteEntry(client, user, vivarium, entry.id)
    deleted.assertStatus(303)

    const { inhabitants, formerInhabitants } = await populationProps(client, user, vivarium)
    assert.lengthOf(inhabitants, 0)
    assert.lengthOf(formerInhabitants, 0)
    const { inhabitant } = await inhabitantProps(client, user, vivarium, neons)
    assert.include(inhabitant as unknown as Record<string, unknown>, {
      plannedMovement: 'arrival',
    })
  })

  test('PLI-20 a stranger gets 404 when planning; on an archived vivarium, planning, editing, completing and dropping are refused, and the page of a planned inhabitant is readable without "Done" nor menu', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const stranger = await UserFactory.create()
    const unseen = await postInhabitant(client, stranger, vivarium, planned())
    unseen.assertStatus(404)
    assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 0)

    await postInhabitant(client, user, vivarium, planned({ quantity: 10 }))
    const inhabitant = await Inhabitant.findByOrFail('species', 'Blue neon')
    const [entry] = await plannedOf(inhabitant)
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()

    const archived = { type: 'error', message: 'This tank is archived: unarchive it to change it.' }
    for (const response of [
      await postInhabitant(client, user, vivarium, planned({ species: 'Cardinal' })),
      await sendForm(client, user, 'put', plannedUrl(vivarium, entry), {
        category: 'inhabitants',
        inhabitantId: inhabitant.id,
        movement: 'arrival',
        quantity: '3',
      }),
      await postEntry(client, user, vivarium, {
        ...movementForm(inhabitant, 'arrival', 10),
        plannedEntryId: entry.id,
      }),
      await sendForm(client, user, 'delete', plannedUrl(vivarium, entry)),
    ]) {
      response.assertFlashMessage('notification', archived)
    }
    assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 1)
    await entry.refresh()
    assert.equal(entry.quantity, 10)
    assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 0)

    const page = await client.get(populationUrl(vivarium, inhabitant)).loginAs(user)
    page.assertStatus(200)
    const html = renderedPage(page)
    assert.include(html, 'data-section="planned"')
    assert.notInclude(html, 'data-done')
    assert.notInclude(html, 'Actions of')
  })
})
