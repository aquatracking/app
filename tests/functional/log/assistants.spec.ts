import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import LogEntry from '#models/log_entry'
import VivariumMember from '#models/vivarium_member'
import logger from '@adonisjs/core/services/logger'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { entriesOf, storeEntry, terrarium, vivariumWithLog } from '#tests/helpers/log'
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

const LOG_TOOLS = [
  'create_log_entry',
  'list_log_entries',
  'list_log_suggestions',
  'update_log_entry',
]

interface ToolEntry {
  id: string
  category: { code: string; label: string }
  occurredAt: { utc: string; local: string }
  comment: string | null
  authorName: string | null
  [field: string]: unknown
}

test.group('Assistants: log', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => serveClients({ [CLIENT_ID]: clientDocument() }))
  group.each.teardown(() => restoreClients())

  test('LOG-32 list_log_entries returns the entries as the page does, with both instants, the share of a water change and the author', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({
      timezone: 'Europe/Paris',
      firstName: 'Ada',
      lastName: 'Lovelace',
    }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    const { token } = await connectApp(user)
    const waterChange = await storeEntry(vivarium, user, 'water_change', '2026-01-25T07:00:00Z', {
      volumeLiters: 20,
      comment: 'Weekly',
    })
    await storeEntry(vivarium, null, 'product', '2026-01-25T06:00:00Z', {
      productName: 'Seachem Prime',
      dose: 5.5,
      doseUnit: 'ml',
    })

    const { data } = await callTool(client, token, 'list_log_entries', { vivariumId: vivarium.id })

    assert.deepEqual(data, {
      page: 1,
      lastPage: 1,
      totalDays: 1,
      entries: [
        {
          id: waterChange.id,
          category: { code: 'water_change', label: 'Water change' },
          occurredAt: { utc: '2026-01-25T07:00:00Z', local: '2026-01-25T08:00' },
          volumeLiters: 20,
          waterChangePercent: 33,
          comment: 'Weekly',
          authorName: 'Ada Lovelace',
          photos: [],
        },
        {
          id: data.entries[1].id,
          category: { code: 'product', label: 'Product dosing' },
          occurredAt: { utc: '2026-01-25T06:00:00Z', local: '2026-01-25T07:00' },
          productName: 'Seachem Prime',
          dose: 5.5,
          doseUnit: 'ml',
          comment: null,
          authorName: null,
          photos: [],
        },
      ],
    })
  })

  test('LOG-32 list_log_entries pages by 20 days, filters by category and by local days, refuses a malformed date', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    const { token } = await connectApp(user)
    const start = DateTime.fromISO('2026-01-01T08:00:00Z', { zone: 'utc' })
    for (let day = 0; day < 21; day++) {
      await storeEntry(vivarium, user, 'pruning', start.plus({ days: day }).toISO()!)
    }
    /**
     * 23:30 UTC on January 9 is January 10 in Paris.
     */
    await storeEntry(vivarium, user, 'water_change', '2026-01-09T23:30:00Z', { volumeLiters: 20 })
    const list = async (args: Record<string, unknown>) => {
      const result = await callTool(client, token, 'list_log_entries', {
        vivariumId: vivarium.id,
        ...args,
      })
      return result
    }
    const instants = async (args: Record<string, unknown>) => {
      const { data } = await list(args)
      return (data.entries as ToolEntry[]).map(
        ({ occurredAt, category }) => `${occurredAt.utc} ${category.code}`
      )
    }

    const first = await list({})
    const firstInstants = await instants({})
    assert.lengthOf(firstInstants, 21)
    assert.equal(firstInstants[0], '2026-01-21T08:00:00Z pruning')
    assert.include(first.data, { page: 1, lastPage: 2, totalDays: 21 })
    assert.deepEqual(await instants({ page: 2 }), ['2026-01-01T08:00:00Z pruning'])

    assert.deepEqual(await instants({ category: 'water_change' }), [
      '2026-01-09T23:30:00Z water_change',
    ])
    assert.deepEqual(await instants({ from: '2026-01-10', to: '2026-01-11' }), [
      '2026-01-11T08:00:00Z pruning',
      '2026-01-10T08:00:00Z pruning',
      '2026-01-09T23:30:00Z water_change',
    ])

    /**
     * In Santiago, September 6, 2026 starts at 01:00: half past midnight
     * on the 7th is after its end.
     */
    user.timezone = 'America/Santiago'
    await user.save()
    await storeEntry(vivarium, user, 'pruning', '2026-09-06T15:00:00Z')
    await storeEntry(vivarium, user, 'pruning', '2026-09-07T03:30:00Z')
    assert.deepEqual(await instants({ from: '2026-09-06', to: '2026-09-06' }), [
      '2026-09-06T15:00:00Z pruning',
    ])

    const unknown = await list({ category: 'feeding' })
    assert.isFalse(unknown.isError)
    assert.deepEqual(unknown.data.entries, [])

    const malformed = await list({ from: '10/01/2026' })
    assert.isTrue(malformed.isError)
    assert.equal(malformed.text, 'Send a valid date as YYYY-MM-DD.')
  })

  test('LOG-33 create_log_entry creates an entry with the user of the connected app as its author', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ firstName: 'Ada', lastName: 'Lovelace' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    const { token } = await connectApp(user)

    const { data } = await callTool(client, token, 'create_log_entry', {
      vivariumId: vivarium.id,
      category: 'product',
      occurredAt: '2026-01-15T18:00',
      productName: ' Seachem Prime ',
      dose: 5.5,
      doseUnit: 'ml',
      comment: 'After the water change',
    })

    const entry = await LogEntry.findByOrFail('vivarium_id', vivarium.id)
    assert.equal(entry.authorId, user.id)
    assert.deepEqual(data, {
      id: entry.id,
      category: { code: 'product', label: 'Product dosing' },
      occurredAt: { utc: '2026-01-15T18:00:00Z', local: '2026-01-15T18:00' },
      productName: 'Seachem Prime',
      dose: 5.5,
      doseUnit: 'ml',
      comment: 'After the water change',
      authorName: 'Ada Lovelace',
      photos: [],
    })

    const now = await callTool(client, token, 'create_log_entry', {
      vivariumId: vivarium.id,
      category: 'pruning',
    })
    const created = DateTime.fromISO(now.data.occurredAt.utc)
    assert.isBelow(Math.abs(created.diffNow('minutes').minutes), 2)
  })

  test('LOG-33 create_log_entry refuses {$i}: {title} in the language of the user')
    .with([
      {
        title: 'an unknown category',
        args: { category: 'feeding' },
        message: 'category: Choisissez une des valeurs proposées',
      },
      {
        title: 'an unknown unit',
        args: { category: 'product', productName: 'Seachem Prime', dose: 5, doseUnit: 'cup' },
        message: 'doseUnit: Choisissez une des valeurs proposées',
      },
      {
        title: 'a date with "Z"',
        args: { category: 'pruning', occurredAt: '2026-01-15T18:00:00Z' },
        message: 'occurredAt: Saisissez une date et une heure valides',
      },
      {
        title: 'a water change without volume',
        args: { category: 'water_change' },
        message: 'volumeLiters: Ce champ est obligatoire',
      },
    ])
    .run(async ({ client, assert }, { args, message }) => {
      const owner = await UserFactory.merge({ locale: 'fr' }).create()
      const { user, vivarium } = await vivariumWithLog({}, owner)
      const { token } = await connectApp(user)

      const result = await callTool(client, token, 'create_log_entry', {
        vivariumId: vivarium.id,
        ...args,
      })

      assert.isTrue(result.isError)
      assert.equal(result.text, message)
      assert.deepEqual(await entriesOf(vivarium), [])
    })

  test('LOG-33 create_log_entry refuses a water change on a terrarium in the language of the user', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await terrarium()
    const { token } = await connectApp(user)
    const messages: Record<string, string> = {}

    for (const locale of ['fr', 'en'] as const) {
      user.locale = locale
      await user.save()
      const result = await callTool(client, token, 'create_log_entry', {
        vivariumId: vivarium.id,
        category: 'water_change',
        volumeLiters: 2,
      })
      assert.isTrue(result.isError)
      messages[locale] = result.text
    }

    assert.deepEqual(messages, {
      fr: "category: Cette catégorie ne s'applique pas à ce type de bac",
      en: 'category: This category does not apply to this kind of tank',
    })
    assert.deepEqual(await entriesOf(vivarium), [])
  })

  test('LOG-34 update_log_entry replaces the arguments given and keeps the others', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const entry = await storeEntry(vivarium, user, 'product', '2026-01-15T18:00:00Z', {
      productName: 'Seachem Prime',
      dose: 5,
      doseUnit: 'ml',
      comment: 'After the water change',
    })

    const dosed = await callTool(client, token, 'update_log_entry', {
      vivariumId: vivarium.id,
      entryId: entry.id,
      dose: 2,
      doseUnit: 'drop',
    })
    assert.include(dosed.data, { id: entry.id, dose: 2, doseUnit: 'drop' })
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z product productName=Seachem Prime dose=2 doseUnit=drop comment=After the water change',
    ])

    await callTool(client, token, 'update_log_entry', {
      vivariumId: vivarium.id,
      entryId: entry.id,
      occurredAt: '2026-01-16T09:30',
      productName: 'Seachem Safe',
      comment: 'Corrected',
    })
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-16T09:30:00Z product productName=Seachem Safe dose=2 doseUnit=drop comment=Corrected',
    ])
  })

  test('LOG-34 update_log_entry refuses {$i}: {title}')
    .with([
      {
        title: 'a dose without its unit',
        args: { dose: 2 },
        message: 'Give the dose and its unit together.',
      },
      {
        title: 'an argument of another category',
        args: { volumeLiters: 20 },
        message: 'volumeLiters: This field does not apply to this category',
      },
      {
        title: 'an empty comment',
        args: { comment: '  ' },
        message: 'comment: send null to remove it, not an empty text.',
      },
      {
        title: 'no argument to change',
        args: {},
        message: 'Give at least one field to change.',
      },
      {
        title: 'a category, which it does not take',
        args: { category: 'note' },
        message: 'Give at least one field to change.',
      },
    ])
    .run(async ({ client, assert }, { args, message }) => {
      const { user, vivarium } = await vivariumWithLog()
      const { token } = await connectApp(user)
      const entry = await storeEntry(vivarium, user, 'product', '2026-01-15T18:00:00Z', {
        productName: 'Seachem Prime',
        comment: 'After the water change',
      })

      const result = await callTool(client, token, 'update_log_entry', {
        vivariumId: vivarium.id,
        entryId: entry.id,
        ...args,
      })

      assert.isTrue(result.isError)
      assert.equal(result.text, message)
      assert.deepEqual(await entriesOf(vivarium), [
        '2026-01-15T18:00:00Z product productName=Seachem Prime comment=After the water change',
      ])
    })

  test('LOG-34 update_log_entry takes no category, and gives "entry not found" for an id that is not a UUID or of another vivarium', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const { token } = await connectApp(user)
    const elsewhere = await storeEntry(other, user, 'pruning', '2026-01-15T18:00:00Z')

    const listing = await mcpRequest(client, token, { method: 'tools/list', params: {} })
    const tools = listing.body().result.tools as {
      name: string
      inputSchema: { properties: Record<string, unknown> }
    }[]
    const update = tools.find(({ name }) => name === 'update_log_entry')!
    assert.notProperty(update.inputSchema.properties, 'category')

    for (const entryId of ['not-an-id', elsewhere.id, '01900000-0000-7000-8000-000000000000']) {
      const result = await callTool(client, token, 'update_log_entry', {
        vivariumId: vivarium.id,
        entryId,
        comment: 'Changed',
      })
      assert.isTrue(result.isError)
      assert.equal(result.text, 'Log entry not found.')
    }
    assert.deepEqual(await entriesOf(other), ['2026-01-15T18:00:00Z pruning'])
  })

  test('LOG-35 a read-only connected app lists neither writing tool of the log, and no tool deletes an entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const readOnly = await connectApp(user, ['read'])
    const other = await UserFactory.create()
    const full = await connectApp(other)

    const readable = await listTools(client, readOnly.token)
    const all = await listTools(client, full.token)

    assert.includeMembers(readable, ['list_log_entries', 'list_log_suggestions'])
    assert.notIncludeMembers(readable, ['create_log_entry', 'update_log_entry'])
    assert.includeMembers(all, LOG_TOOLS)
    assert.deepEqual(
      all.filter((name) => /delete|remove|destroy/.test(name)),
      []
    )

    const refused = await callTool(client, readOnly.token, 'create_log_entry', {
      vivariumId: vivarium.id,
      category: 'pruning',
    })
    assert.isNull(refused.data)
    assert.deepEqual(await entriesOf(vivarium), [])
  })

  test('LOG-35 on an archived vivarium the log is listed and its writing tools are refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const entry = await storeEntry(vivarium, user, 'maintenance', '2026-01-15T18:00:00Z', {
      task: 'Rinse the prefilter',
    })
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()
    const args = { vivariumId: vivarium.id }

    const listed = await callTool(client, token, 'list_log_entries', args)
    const suggested = await callTool(client, token, 'list_log_suggestions', args)
    assert.lengthOf(listed.data.entries, 1)
    assert.deepEqual(suggested.data, { products: [], tasks: ['Rinse the prefilter'] })

    for (const result of [
      await callTool(client, token, 'create_log_entry', { ...args, category: 'pruning' }),
      await callTool(client, token, 'update_log_entry', {
        ...args,
        entryId: entry.id,
        comment: 'Changed',
      }),
    ]) {
      assert.isTrue(result.isError)
      assert.equal(result.text, 'This tank is archived: unarchive it to change it.')
    }
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z maintenance task=Rinse the prefilter',
    ])
  })

  test('LOG-36 the tools of the log give "tank not found" for a vivarium of another user, and work for a member', async ({
    client,
    assert,
  }) => {
    const { user: owner, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, owner, 'pruning', '2026-01-15T18:00:00Z')
    const stranger = await connectApp(await UserFactory.create())
    const memberUser = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: memberUser.id })
    const member = await connectApp(memberUser)
    const calls: [string, Record<string, unknown>][] = [
      ['list_log_entries', {}],
      ['list_log_suggestions', {}],
      ['create_log_entry', { category: 'note', occurredAt: '2026-01-16T18:00', comment: 'Seen' }],
      ['update_log_entry', { entryId: entry.id, comment: 'Vallisneria' }],
    ]

    for (const [name, args] of calls) {
      const result = await callTool(client, stranger.token, name, {
        vivariumId: vivarium.id,
        ...args,
      })
      assert.isTrue(result.isError, name)
      assert.equal(result.text, 'Tank not found.', name)
    }
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z pruning'])

    for (const [name, args] of calls) {
      const result = await callTool(client, member.token, name, {
        vivariumId: vivarium.id,
        ...args,
      })
      assert.isFalse(result.isError, name)
    }
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z pruning comment=Vallisneria',
      '2026-01-16T18:00:00Z note comment=Seen',
    ])
    const note = await LogEntry.findByOrFail('category', 'note')
    assert.equal(note.authorId, memberUser.id)
  })

  test('LOG-37 the consent screen and the connected apps of the profile cite the log, in French and in English', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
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

    assert.include(
      texts.fr.consent,
      'Consulter vos bacs, leurs dernières valeurs, leur historique, leur journal et'
    )
    assert.include(texts.fr.consent, 'En plus, créer des relevés et des entrées du journal')
    assert.include(texts.fr.profile, 'saisir des relevés et tenir leur journal')
    assert.include(texts.en.consent, 'their history, their log and how their parameters change')
    assert.include(texts.en.consent, 'Also create readings and log entries')
    assert.include(texts.en.profile, 'enter readings and keep their log')
  })

  test('LOG-37 the instructions of the MCP server present the log', async ({ client, assert }) => {
    const { user } = await vivariumWithLog()
    const { token } = await connectApp(user)

    const response = await mcpRequest(client, token, { method: 'server/discover', params: {} })

    assert.include(
      response.body().result.instructions,
      'keeps the log of what was done to each tank: water changes, top-offs, products added, maintenance'
    )
  })

  test('LOG-37 the calls of the tools of the log are logged without comment, product, task, volume nor dose', async ({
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
      const args = { vivariumId: vivarium.id, occurredAt: '2026-01-15T18:00' }
      await callTool(client, token, 'create_log_entry', {
        ...args,
        category: 'product',
        productName: 'Secret product',
        dose: 7.31,
        doseUnit: 'ml',
        comment: 'Secret comment',
      })
      await callTool(client, token, 'create_log_entry', {
        ...args,
        category: 'water_change',
        volumeLiters: 12.34,
      })
      const maintenance = await callTool(client, token, 'create_log_entry', {
        ...args,
        category: 'maintenance',
        task: 'Secret task',
      })
      await callTool(client, token, 'update_log_entry', {
        vivariumId: vivarium.id,
        entryId: maintenance.data.id,
        task: 'Other secret task',
      })
      await callTool(client, token, 'list_log_entries', { vivariumId: vivarium.id })
      await callTool(client, token, 'list_log_suggestions', { vivariumId: vivarium.id })
    } finally {
      /**
       * Back to the method of the prototype.
       */
      delete (logger as { info?: unknown }).info
    }

    const calls = lines
      .filter((line) => (line as unknown[])[1] === 'MCP tool call')
      .map(([log]: any) => `${log.tool} ${log.outcome}`)
    assert.deepEqual(calls, [
      'create_log_entry success',
      'create_log_entry success',
      'create_log_entry success',
      'update_log_entry success',
      'list_log_entries success',
      'list_log_suggestions success',
    ])
    const text = JSON.stringify(lines)
    for (const secret of ['Secret', 'secret', '7.31', '12.34']) {
      assert.notInclude(text, secret)
    }
  })

  test('LOG-39 create_log_entry creates a top-off without volumeLiters', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)

    const { data } = await callTool(client, token, 'create_log_entry', {
      vivariumId: vivarium.id,
      category: 'top_off',
      occurredAt: '2026-01-15T18:00',
    })

    assert.deepInclude(data, {
      category: { code: 'top_off', label: 'Top-off' },
      volumeLiters: null,
    })
    assert.notProperty(data, 'waterChangePercent')
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z top_off'])
  })

  test('LOG-33 create_log_entry takes an empty text as an absent field', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)

    const { data } = await callTool(client, token, 'create_log_entry', {
      vivariumId: vivarium.id,
      category: 'water_change',
      occurredAt: '2026-01-15T18:00',
      volumeLiters: 20,
      productName: '',
      doseUnit: '',
      task: ' ',
      comment: '',
    })

    assert.deepInclude(data, { volumeLiters: 20, comment: null })
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z water_change volumeLiters=20',
    ])
  })

  test('LOG-42 list_log_suggestions returns the products, with the dose and unit the form pre-fills on this vivarium, and the tasks, with the read right', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const neighbour = await UserFactory.create()
    const { vivarium: hidden } = await vivariumWithLog({}, neighbour)
    const { vivarium: left } = await vivariumWithLog({}, neighbour)
    const membership = await VivariumMember.create({ vivariumId: left.id, userId: user.id })
    await membership.delete()
    const { token } = await connectApp(user, ['read'])
    await storeEntry(vivarium, user, 'product', '2026-01-12T08:00:00Z', {
      productName: 'Easy-Life Profito',
      dose: 5.5,
      doseUnit: 'ml',
    })
    await storeEntry(other, user, 'product', '2026-01-11T08:00:00Z', {
      productName: 'JBL Ferropol',
      dose: 2,
      doseUnit: 'pump',
    })
    await storeEntry(vivarium, user, 'maintenance', '2026-01-10T08:00:00Z', {
      task: 'Rinse the prefilter',
    })
    for (const [unseen, name] of [
      [hidden, 'Never seen'],
      [left, 'Left behind'],
    ] as const) {
      await storeEntry(unseen, user, 'product', '2026-01-13T08:00:00Z', { productName: name })
      await storeEntry(unseen, user, 'maintenance', '2026-01-13T08:00:00Z', { task: name })
    }

    const { data } = await callTool(client, token, 'list_log_suggestions', {
      vivariumId: vivarium.id,
    })
    const unseen = await callTool(client, token, 'list_log_suggestions', {
      vivariumId: hidden.id,
    })

    assert.deepEqual(data, {
      products: [
        { name: 'Easy-Life Profito', dose: 5.5, doseUnit: 'ml' },
        { name: 'JBL Ferropol', dose: null, doseUnit: 'pump' },
      ],
      tasks: ['Rinse the prefilter'],
    })
    assert.isTrue(unseen.isError)
    assert.equal(unseen.text, 'Tank not found.')
  })

  test('LOG-42 the writing tools of the log cite list_log_suggestions; a maintenance needs its task, which cannot be emptied', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)

    const listing = await mcpRequest(client, token, { method: 'tools/list', params: {} })
    const tools = listing.body().result.tools as { name: string; description: string }[]
    for (const name of ['create_log_entry', 'update_log_entry']) {
      assert.include(tools.find((tool) => tool.name === name)!.description, 'list_log_suggestions')
    }

    const args = { vivariumId: vivarium.id, occurredAt: '2026-01-15T18:00' }
    const without = await callTool(client, token, 'create_log_entry', {
      ...args,
      category: 'maintenance',
    })
    assert.isTrue(without.isError)
    assert.equal(without.text, 'task: This field is required')

    const created = await callTool(client, token, 'create_log_entry', {
      ...args,
      category: 'maintenance',
      task: 'Rinse the prefilter',
    })
    assert.include(created.data, { task: 'Rinse the prefilter' })

    const emptied = await callTool(client, token, 'update_log_entry', {
      vivariumId: vivarium.id,
      entryId: created.data.id,
      task: ' ',
    })
    assert.isTrue(emptied.isError)
    assert.equal(emptied.text, 'task: this field cannot be emptied by an assistant.')
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z maintenance task=Rinse the prefilter',
    ])
  })

  test('LOG-43 update_log_entry removes the comment with null and keeps the other fields, but not the comment of a note', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const product = await storeEntry(vivarium, user, 'product', '2026-01-15T18:00:00Z', {
      productName: 'Seachem Prime',
      comment: 'After the water change',
    })
    await storeEntry(vivarium, user, 'note', '2026-01-15T19:00:00Z', { comment: 'Cloudy' })
    const note = await LogEntry.query()
      .where('vivarium_id', vivarium.id)
      .where('category', 'note')
      .firstOrFail()

    const cleared = await callTool(client, token, 'update_log_entry', {
      vivariumId: vivarium.id,
      entryId: product.id,
      comment: null,
    })
    assert.isFalse(cleared.isError, cleared.text)
    const refused = await callTool(client, token, 'update_log_entry', {
      vivariumId: vivarium.id,
      entryId: note.id,
      comment: null,
    })
    assert.isTrue(refused.isError)
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z product productName=Seachem Prime',
      '2026-01-15T19:00:00Z note comment=Cloudy',
    ])
  })
})
