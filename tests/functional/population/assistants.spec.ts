import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import LogEntry from '#models/log_entry'
import Inhabitant from '#models/inhabitant'
import VivariumMember from '#models/vivarium_member'
import RecurringTask from '#models/recurring_task'
import logger from '@adonisjs/core/services/logger'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { vivariumWithLog } from '#tests/helpers/log'
import { storePlanned, storeTask } from '#tests/helpers/routine'
import { movementsOf, storeInhabitant, storeMovement } from '#tests/helpers/population'
import {
  CLIENT_ID,
  authorizeQuery,
  callTool,
  clientDocument,
  connectApp,
  listTools,
  mcpRequest,
  pkce,
  restoreClients,
  serveClients,
} from '#tests/helpers/assistants'

const NEW = {
  species: 'Neon tetra',
  scientificName: 'Paracheirodon innesi',
  kind: 'fauna',
  quantity: 12,
  occurredAt: '2026-01-15T18:00',
}

/**
 * The population through the MCP server (docs/features/17-population.md,
 * "Assistants").
 */
test.group('Assistants: population', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => serveClients({ [CLIENT_ID]: clientDocument() }))
  group.each.teardown(() => restoreClients())

  test('POP-34 create_inhabitant creates the inhabitant and its first entry by the user of the app, list_inhabitants returns it with its number, the former ones only on demand', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const former = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(former, '2026-01-10T18:00:00Z', 'arrival', 3)
    await storeMovement(former, '2026-01-11T18:00:00Z', 'removal')

    const created = await callTool(client, token, 'create_inhabitant', {
      vivariumId: vivarium.id,
      ...NEW,
    })

    assert.isFalse(created.isError, created.text)
    assert.include(created.data.inhabitant, {
      displayName: 'Neon tetra',
      count: 12,
      counted: true,
      former: false,
    })
    assert.include(created.data.entry, { movement: 'arrival', quantity: 12, countAfter: 12 })
    const inhabitant = await Inhabitant.findByOrFail('species', 'Neon tetra')
    const [entry] = await LogEntry.query().where('inhabitant_id', inhabitant.id)
    assert.equal(entry.authorId, user.id)

    const current = await callTool(client, token, 'list_inhabitants', { vivariumId: vivarium.id })
    assert.deepEqual(
      current.data.inhabitants.map(
        ({ displayName, count }: { displayName: string; count: number }) =>
          `${displayName} ${count}`
      ),
      ['Neon tetra 12']
    )
    assert.deepEqual(
      current.data.species.map(({ species }: { species: string }) => species),
      ['Neon tetra', 'Guppy']
    )
    const all = await callTool(client, token, 'list_inhabitants', {
      vivariumId: vivarium.id,
      includeFormer: true,
    })
    assert.deepEqual(
      all.data.inhabitants.map(
        ({ displayName, former: isFormer }: { displayName: string; former: boolean }) =>
          `${displayName}${isFormer ? ' former' : ''}`
      ),
      ['Neon tetra', 'Guppy former']
    )
  })

  test('POP-34 an unknown kind or movement, and a birth for flora, are refused in the language of the user', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    const { token } = await connectApp(user)

    const kind = await callTool(client, token, 'create_inhabitant', {
      vivariumId: vivarium.id,
      ...NEW,
      kind: 'mineral',
    })
    const movement = await callTool(client, token, 'create_inhabitant', {
      vivariumId: vivarium.id,
      ...NEW,
      movement: 'theft',
    })
    const birth = await callTool(client, token, 'create_inhabitant', {
      vivariumId: vivarium.id,
      ...NEW,
      kind: 'flora',
      movement: 'birth',
    })

    for (const [result, field] of [
      [kind, 'kind'],
      [movement, 'movement'],
    ] as const) {
      assert.isTrue(result.isError)
      assert.match(result.text, new RegExp(`^${field}: .*(valeur|choix|invalide|sélectionn)`, 'i'))
    }
    assert.isTrue(birth.isError)
    assert.equal(
      birth.text,
      'movement: Une plante ne naît pas : notez ses boutures par un comptage'
    )
    assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 0)
  })

  test('POP-35 create_log_entry creates a movement and refuses a death that makes the number negative; update_log_entry refuses inhabitantId and a quantity null', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const other = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)
    const args = {
      vivariumId: vivarium.id,
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      occurredAt: '2026-01-15T18:00',
    }

    const death = await callTool(client, token, 'create_log_entry', {
      ...args,
      movement: 'death',
      quantity: 2,
    })
    assert.isFalse(death.isError, death.text)
    assert.include(death.data, {
      movement: 'death',
      quantity: 2,
      countAfter: 3,
      inhabitantName: 'Neon tetra',
    })
    const negative = await callTool(client, token, 'create_log_entry', {
      ...args,
      movement: 'death',
      quantity: 7,
    })
    assert.isTrue(negative.isError)
    assert.equal(negative.text, 'quantity: There are only 3 individuals at that time')

    const update = (changes: Record<string, unknown>) =>
      callTool(client, token, 'update_log_entry', {
        vivariumId: vivarium.id,
        entryId: death.data.id,
        ...changes,
      })
    const moved = await update({ inhabitantId: other.id })
    const emptied = await update({ quantity: null })
    assert.isTrue(moved.isError)
    assert.equal(
      moved.text,
      'The inhabitant of an entry does not change: the entry is deleted in the app and entered again.'
    )
    assert.isTrue(emptied.isError)
    assert.deepEqual(await movementsOf(inhabitant), [
      '2026-01-10T18:00:00Z arrival 5',
      '2026-01-15T18:00:00Z death 2',
    ])
    const raised = await update({ quantity: 3 })
    assert.isFalse(raised.isError, raised.text)
    assert.include(raised.data, { quantity: 3, countAfter: 2 })
  })

  test('POP-35 update_inhabitant edits the card, refuses kind and removes the name with null', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra', name: 'Top' })
    const update = (changes: Record<string, unknown>) =>
      callTool(client, token, 'update_inhabitant', {
        vivariumId: vivarium.id,
        inhabitantId: inhabitant.id,
        ...changes,
      })

    const edited = await update({ species: 'Cardinal tetra', counted: false })
    assert.isFalse(edited.isError, edited.text)
    assert.include(edited.data, { species: 'Cardinal tetra', displayName: 'Top', counted: false })
    const kind = await update({ kind: 'flora' })
    assert.isTrue(kind.isError)
    assert.equal(kind.text, 'kind: Fauna or flora cannot change after creation')
    const empty = await update({ species: '  ' })
    assert.isTrue(empty.isError)
    const unnamed = await update({ name: null })
    assert.isFalse(unnamed.isError, unnamed.text)
    await inhabitant.refresh()
    assert.include(inhabitant.serialize(), {
      species: 'Cardinal tetra',
      name: null,
      kind: 'fauna',
      counted: false,
    })
  })

  test('POP-35 list_log_entries returns the inhabitant, the movement, the quantity, the number after each entry and the difference of a count', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 12)
    await storeMovement(neons, '2026-01-12T18:00:00Z', 'census', 10)
    await storeMovement(neons, '2026-01-14T18:00:00Z', 'death', 1)

    const listed = await callTool(client, token, 'list_log_entries', {
      vivariumId: vivarium.id,
      category: 'inhabitants',
    })

    assert.isFalse(listed.isError, listed.text)
    assert.deepEqual(
      listed.data.entries.map((entry: Record<string, unknown>) => ({
        inhabitantId: entry.inhabitantId,
        inhabitantName: entry.inhabitantName,
        movement: entry.movement,
        quantity: entry.quantity,
        countAfter: entry.countAfter,
        difference: entry.difference,
      })),
      [
        { movement: 'death', quantity: 1, countAfter: 9, difference: null },
        { movement: 'census', quantity: 10, countAfter: 10, difference: -2 },
        { movement: 'arrival', quantity: 12, countAfter: 12, difference: null },
      ].map((entry) => ({ inhabitantId: neons.id, inhabitantName: 'Neon tetra', ...entry }))
    )
  })

  test('POP-30 create_recurring_task then list_recurring_tasks return a template of the inhabitants with its inhabitant, its movement, its quantity and its displayed name', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 12)

    const created = await callTool(client, token, 'create_recurring_task', {
      vivariumId: vivarium.id,
      category: 'inhabitants',
      inhabitantId: neons.id,
      movement: 'arrival',
      quantity: 5,
      recurrence: { frequency: 'month', interval: 1, monthDay: 1 },
    })
    assert.isFalse(created.isError, created.text)

    const listed = await callTool(client, token, 'list_recurring_tasks', {
      vivariumId: vivarium.id,
    })
    assert.isFalse(listed.isError, listed.text)
    assert.lengthOf(listed.data.recurringTasks, 1)
    assert.deepInclude(listed.data.recurringTasks[0], {
      id: created.data.id,
      category: { code: 'inhabitants', label: 'Inhabitants' },
      inhabitantId: neons.id,
      inhabitantName: 'Neon tetra',
      movement: 'arrival',
      quantity: 5,
    })
    const task = await RecurringTask.findOrFail(created.data.id)
    assert.include(task.serialize(), { inhabitantId: neons.id, movement: 'arrival', quantity: 5 })
  })

  test('POP-30 update_recurring_task and update_planned_entry refuse an empty movement or inhabitant, and keep the template', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const template = {
      category: 'inhabitants' as const,
      inhabitantId: neons.id,
      movement: 'census' as const,
    }
    const task = await storeTask(vivarium, template, {
      frequency: 'month',
      monthDay: 1,
      startsOn: DateTime.utc().toISODate()!,
    })
    const entry = await storePlanned(vivarium, template)

    for (const [name, ids, model] of [
      ['update_recurring_task', { recurringTaskId: task.id }, task],
      ['update_planned_entry', { plannedEntryId: entry.id }, entry],
    ] as const) {
      const update = (changes: Record<string, unknown>) =>
        callTool(client, token, name, { vivariumId: vivarium.id, ...ids, ...changes })
      for (const movement of ['', '   ']) {
        const result = await update({ movement })
        assert.isTrue(result.isError, `${name} "${movement}"`)
        assert.equal(result.text, 'movement: this field cannot be emptied by an assistant.')
      }
      const inhabitant = await update({ inhabitantId: '' })
      assert.isTrue(inhabitant.isError, name)
      assert.equal(inhabitant.text, 'Inhabitant not found.')
      await model.refresh()
      assert.include(model.serialize(), { inhabitantId: neons.id, movement: 'census' })
    }
  })

  test('POP-36 a read-only app sees neither create_inhabitant nor update_inhabitant, and no tool deletes an inhabitant', async ({
    client,
    assert,
  }) => {
    const readOnly = await connectApp(await UserFactory.create(), ['read'])
    const writer = await connectApp(await UserFactory.create())

    const readTools = await listTools(client, readOnly.token)
    const allTools = await listTools(client, writer.token)

    assert.include(readTools, 'list_inhabitants')
    assert.notInclude(readTools, 'create_inhabitant')
    assert.notInclude(readTools, 'update_inhabitant')
    assert.includeMembers(allTools, ['list_inhabitants', 'create_inhabitant', 'update_inhabitant'])
    assert.isEmpty(allTools.filter((name) => /delete|remove/.test(name)))
  })

  test('POP-36 the tools answer "Tank not found" for an unseen vivarium, work for a member, refuse writing on an archived vivarium, and "Inhabitant not found" for a wrong inhabitant', async ({
    client,
    assert,
  }) => {
    const { user: owner, vivarium } = await vivariumWithLog()
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    const stranger = await UserFactory.create()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const { vivarium: other } = await vivariumWithLog({}, owner)
    const foreign = await storeInhabitant(other, { species: 'Guppy' })
    const calls = (inhabitantId: string) =>
      [
        ['list_inhabitants', { vivariumId: vivarium.id }],
        ['create_inhabitant', { vivariumId: vivarium.id, ...NEW, species: 'Corydoras' }],
        ['update_inhabitant', { vivariumId: vivarium.id, inhabitantId, name: 'Top' }],
      ] as const

    const unseen = await connectApp(stranger)
    for (const [name, args] of calls(inhabitant.id)) {
      const result = await callTool(client, unseen.token, name, args)
      assert.isTrue(result.isError, name)
      assert.equal(result.text, 'Tank not found.', name)
    }

    const ofMember = await connectApp(member)
    for (const [name, args] of calls(inhabitant.id)) {
      const result = await callTool(client, ofMember.token, name, args)
      assert.isFalse(result.isError, `${name} ${result.text}`)
    }

    const ofOwner = await connectApp(owner)
    for (const inhabitantId of [foreign.id, 'not-an-id', '01a26e9e-0000-7000-8000-000000000001']) {
      const updated = await callTool(client, ofOwner.token, 'update_inhabitant', {
        vivariumId: vivarium.id,
        inhabitantId,
        name: 'Other',
      })
      const entry = await callTool(client, ofOwner.token, 'create_log_entry', {
        vivariumId: vivarium.id,
        category: 'inhabitants',
        inhabitantId,
        movement: 'arrival',
        quantity: 1,
      })
      const task = await callTool(client, ofOwner.token, 'create_planned_entry', {
        vivariumId: vivarium.id,
        category: 'inhabitants',
        inhabitantId,
      })
      for (const result of [updated, entry, task]) {
        assert.isTrue(result.isError, inhabitantId)
        assert.equal(result.text, 'Inhabitant not found.', inhabitantId)
      }
    }

    vivarium.archivedAt = DateTime.now()
    await vivarium.save()
    for (const [name, args] of calls(inhabitant.id).slice(1)) {
      const result = await callTool(client, ofOwner.token, name, args)
      assert.isTrue(result.isError, name)
      assert.equal(result.text, 'This tank is archived: unarchive it to change it.', name)
    }
    const listed = await callTool(client, ofOwner.token, 'list_inhabitants', {
      vivariumId: vivarium.id,
    })
    assert.isFalse(listed.isError)
  })

  test('POP-37 the calls of the tools of the population are logged without species, name, number nor comment', async ({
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
      })
      await callTool(client, token, 'update_inhabitant', {
        vivariumId: vivarium.id,
        inhabitantId: created.data.inhabitant.id,
        name: 'Other secret name',
      })
      await callTool(client, token, 'create_log_entry', {
        vivariumId: vivarium.id,
        category: 'inhabitants',
        inhabitantId: created.data.inhabitant.id,
        movement: 'death',
        quantity: 61_427,
        comment: 'Secret death',
      })
      await callTool(client, token, 'list_inhabitants', { vivariumId: vivarium.id })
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
      'Other secret name',
      '73519',
      '61427',
      'Secret comment',
      'Secret death',
    ]) {
      assert.notInclude(text, secret)
    }
  })

  test('POP-37 the instructions of the MCP server, the consent screen and the connected apps of the profile cite the population, in French and in English', async ({
    client,
    assert,
  }) => {
    const { user } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const discover = await mcpRequest(client, token, { method: 'server/discover', params: {} })
    assert.include(
      discover.body().result.instructions,
      'Each tank has a population (list_inhabitants)'
    )

    const texts: Record<string, { consent: string; profile: string }> = {}
    for (const locale of ['fr', 'en'] as const) {
      user.locale = locale
      await user.save()
      const consent = await client
        .get('/oauth/authorize')
        .qs(authorizeQuery(pkce().challenge))
        .loginAs(user)
      consent.assertStatus(200)
      const profile = await client.get('/profile').loginAs(user)
      texts[locale] = {
        consent: textOf(renderedPage(consent)),
        profile: textOf(renderedPage(profile)),
      }
    }

    assert.include(texts.fr.consent, 'leurs entrées prévues et leur population')
    assert.include(texts.fr.consent, 'créer ou modifier les habitants et noter leurs mouvements')
    assert.include(texts.fr.profile, 'tenir leur journal et leur population')
    assert.include(texts.en.consent, 'their planned entries and their population')
    assert.include(texts.en.consent, 'create or edit the inhabitants and record their movements')
    assert.include(texts.en.profile, 'keep their log and their population')
  })
})
