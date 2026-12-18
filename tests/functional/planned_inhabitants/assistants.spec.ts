import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import Inhabitant from '#models/inhabitant'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import logger from '@adonisjs/core/services/logger'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { vivariumWithLog } from '#tests/helpers/log'
import { storePlanned } from '#tests/helpers/routine'
import { movementsOf, storeInhabitant, storeMovement } from '#tests/helpers/population'
import {
  CLIENT_ID,
  callTool,
  clientDocument,
  connectApp,
  listTools,
  mcpRequest,
  restoreClients,
  serveClients,
} from '#tests/helpers/assistants'

/**
 * A local date ("YYYY-MM-DD") some days from today, in the time zone of
 * the user.
 */
function inDays(user: User, days: number) {
  return DateTime.now().setZone(user.timezone).plus({ days }).toISODate()!
}

const PLANNED = {
  species: 'Blue neon',
  scientificName: 'Paracheirodon simulans',
  kind: 'fauna',
  quantity: 10,
  planned: true,
}

/**
 * Planned inhabitants through the MCP server
 * (docs/features/18-planned-inhabitants.md, "Assistants").
 */
test.group('Assistants: planned inhabitants', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => serveClients({ [CLIENT_ID]: clientDocument() }))
  group.each.teardown(() => restoreClients())

  test('PLI-21 create_inhabitant with planned, dueOn and instructions creates the inhabitant and its planned entry without log entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const dueOn = inDays(user, 2)

    const created = await callTool(client, token, 'create_inhabitant', {
      vivariumId: vivarium.id,
      ...PLANNED,
      dueOn,
      instructions: 'Acclimate slowly',
    })

    assert.isFalse(created.isError, created.text)
    assert.include(created.data.inhabitant, { displayName: 'Blue neon', planned: true })
    assert.notProperty(created.data.inhabitant, 'count')
    assert.include(created.data.plannedEntry, {
      inhabitantName: 'Blue neon',
      movement: 'arrival',
      quantity: 10,
      instructions: 'Acclimate slowly',
      dueOn,
    })
    const inhabitant = await Inhabitant.findByOrFail('species', 'Blue neon')
    const entry = await PlannedEntry.findOrFail(created.data.plannedEntry.id)
    assert.equal(entry.inhabitantId, inhabitant.id)
    assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 0)
  })

  test('PLI-21 occurredAt with planned, dueOn without planned and a planned count are refused in the language of the user', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    const { token } = await connectApp(user)

    const occurredAt = await callTool(client, token, 'create_inhabitant', {
      vivariumId: vivarium.id,
      ...PLANNED,
      occurredAt: '2026-01-15T18:00',
    })
    const dueOn = await callTool(client, token, 'create_inhabitant', {
      vivariumId: vivarium.id,
      ...PLANNED,
      planned: undefined,
      dueOn: inDays(user, 2),
    })
    const census = await callTool(client, token, 'create_inhabitant', {
      vivariumId: vivarium.id,
      ...PLANNED,
      movement: 'census',
    })

    assert.isTrue(occurredAt.isError)
    assert.include(
      occurredAt.text,
      "Un habitant prévu n'a pas encore d'entrée : envoyez dueOn, sa date prévue, au lieu d'occurredAt."
    )
    assert.isTrue(dueOn.isError)
    assert.include(
      dueOn.text,
      "dueOn et instructions ne s'envoient qu'avec planned: true, pour un habitant prévu."
    )
    assert.isTrue(census.isError)
    assert.match(census.text, /^movement: .*(valeur|choix|invalide|sélectionn)/i)
    assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 0)
  })

  test('PLI-22 list_inhabitants returns a planned inhabitant without number, even without includeFormer; list_planned_entries returns its planned entry; no tool drops nor deletes', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 12)
    const expected = await storeInhabitant(vivarium, { species: 'Blue neon' })
    const entry = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: expected.id,
      movement: 'arrival',
      quantity: 10,
    })

    const listed = await callTool(client, token, 'list_inhabitants', { vivariumId: vivarium.id })
    assert.deepEqual(
      listed.data.inhabitants.map(
        ({
          displayName,
          planned,
          count,
        }: {
          displayName: string
          planned: boolean
          count?: number
        }) => `${displayName} ${planned ? 'planned' : count}`
      ),
      ['Neon tetra 12', 'Blue neon planned']
    )
    const planned = listed.data.inhabitants[1]
    for (const absent of ['count', 'former', 'firstAt', 'departedAt']) {
      assert.notProperty(planned, absent)
    }

    const plannedList = await callTool(client, token, 'list_planned_entries', {
      vivariumId: vivarium.id,
    })
    assert.isFalse(plannedList.isError, plannedList.text)
    const text = JSON.stringify(plannedList.data)
    assert.include(text, entry.id)
    assert.include(text, '"inhabitantName":"Blue neon"')

    for (const name of await listTools(client, token)) {
      assert.notMatch(name, /delete|drop|remove/, name)
    }
  })

  test('PLI-4 PLI-22 the tools refuse a death, a recurring task or a planned count for a planned inhabitant, and a change of category of its planned arrival', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const inhabitant = await storeInhabitant(vivarium, { species: 'Blue neon' })
    const entry = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'arrival',
      quantity: 10,
    })

    const death = await callTool(client, token, 'create_log_entry', {
      vivariumId: vivarium.id,
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'death',
      quantity: 1,
      occurredAt: '2026-01-20T18:00',
    })
    const task = await callTool(client, token, 'create_recurring_task', {
      vivariumId: vivarium.id,
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'census',
      recurrence: { frequency: 'week', interval: 1, weekdays: [7] },
    })
    const count = await callTool(client, token, 'create_planned_entry', {
      vivariumId: vivarium.id,
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'census',
    })
    const category = await callTool(client, token, 'update_planned_entry', {
      vivariumId: vivarium.id,
      plannedEntryId: entry.id,
      movement: 'census',
    })

    for (const [refused, field] of [
      [death, 'movement: This inhabitant has not arrived yet'],
      [task, 'inhabitantId: This inhabitant has not arrived yet'],
      [count, 'inhabitantId: This inhabitant has not arrived yet'],
      [category, 'movement: This inhabitant has not arrived yet'],
    ] as const) {
      assert.isTrue(refused.isError, refused.text)
      assert.include(refused.text, field)
    }
    assert.lengthOf(await movementsOf(inhabitant), 0)
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 0)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 1)
    await entry.refresh()
    assert.equal(entry.movement, 'arrival')
  })

  test('PLI-22 list_agenda returns the planned entry of a planned inhabitant with its identifier and its displayed name', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const inhabitant = await storeInhabitant(vivarium, { species: 'Blue neon' })
    await storePlanned(
      vivarium,
      { category: 'inhabitants', inhabitantId: inhabitant.id, movement: 'arrival', quantity: 10 },
      inDays(user, 2)
    )

    const agenda = await callTool(client, token, 'list_agenda', { vivariumId: vivarium.id })

    assert.isFalse(agenda.isError, agenda.text)
    const text = JSON.stringify(agenda.data)
    assert.include(text, `"inhabitantId":"${inhabitant.id}"`)
    assert.include(text, '"inhabitantName":"Blue neon"')
  })

  test('PLI-6 PLI-22 create_log_entry with plannedEntryId and a partial arrival returns the quantity still planned', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const inhabitant = await storeInhabitant(vivarium, { species: 'Blue neon' })
    const entry = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'arrival',
      quantity: 10,
    })
    const arrival = (quantity: number) =>
      callTool(client, token, 'create_log_entry', {
        vivariumId: vivarium.id,
        category: 'inhabitants',
        inhabitantId: inhabitant.id,
        movement: 'arrival',
        quantity,
        occurredAt: '2026-01-20T18:00',
        plannedEntryId: entry.id,
      })

    const partial = await arrival(6)
    assert.isFalse(partial.isError, partial.text)
    assert.equal(partial.data.remainingPlannedQuantity, 4)
    await entry.refresh()
    assert.equal(entry.quantity, 4)

    const rest = await arrival(4)
    assert.isFalse(rest.isError, rest.text)
    assert.notProperty(rest.data, 'remainingPlannedQuantity')
    assert.isNull(await PlannedEntry.find(entry.id))
    assert.lengthOf(await movementsOf(inhabitant), 2)
  })

  test('PLI-23 the calls of the tools of planned inhabitants are logged without species, name, number, comment nor instructions; the instructions of the server cite them', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const lines: unknown[] = []
    const info = logger.info.bind(logger)
    logger.info = ((...args: unknown[]) => {
      lines.push(args)
      return info(...(args as Parameters<typeof info>))
    }) as typeof logger.info
    try {
      const created = await callTool(client, token, 'create_inhabitant', {
        vivariumId: vivarium.id,
        species: 'Secret species',
        scientificName: 'Secretus scientificus',
        name: 'Secret name',
        kind: 'fauna',
        quantity: 73_519,
        comment: 'Secret comment',
        instructions: 'Secret instructions',
        planned: true,
      })
      await callTool(client, token, 'create_log_entry', {
        vivariumId: vivarium.id,
        category: 'inhabitants',
        inhabitantId: created.data.inhabitant.id,
        movement: 'arrival',
        quantity: 61_427,
        comment: 'Secret arrival',
        plannedEntryId: created.data.plannedEntry.id,
      })
      await callTool(client, token, 'list_inhabitants', { vivariumId: vivarium.id })
      await callTool(client, token, 'list_planned_entries', { vivariumId: vivarium.id })
    } finally {
      /**
       * Back to the method of the prototype.
       */
      delete (logger as { info?: unknown }).info
    }

    const text = JSON.stringify(lines)
    assert.include(text, 'create_inhabitant')
    for (const secret of [
      'Secret species',
      'Secretus',
      'Secret name',
      '73519',
      '61427',
      'Secret comment',
      'Secret instructions',
      'Secret arrival',
    ]) {
      assert.notInclude(text, secret)
    }

    const discover = await mcpRequest(client, token, { method: 'server/discover', params: {} })
    assert.include(discover.body().result.instructions, 'planned: true')
  })
})
