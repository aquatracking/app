import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import VivariumMember from '#models/vivarium_member'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { countQueries } from '#tests/helpers/schedule'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { vivariumWithLog } from '#tests/helpers/log'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { storeLinked, storePlanned, storeTask } from '#tests/helpers/routine'
import {
  CLIENT_ID,
  callTool,
  clientDocument,
  connectApp,
  listTools,
  restoreClients,
  serveClients,
} from '#tests/helpers/assistants'

/**
 * The routine, the planned entries and the agenda through the tools of
 * the MCP server (docs/features/15-routine.md, "Assistants").
 */

/**
 * Wednesday 9 December 2026, at noon in UTC.
 */
const NOW = '2026-12-09T12:00:00Z'

const WRITE_TOOLS = [
  'create_planned_entry',
  'create_recurring_task',
  'update_planned_entry',
  'update_recurring_task',
]

const READ_TOOLS = ['list_agenda', 'list_planned_entries', 'list_recurring_tasks']

const WATER_CHANGE = {
  category: 'water_change',
  volumeLiters: 15,
  recurrence: { frequency: 'week', interval: 1, weekdays: [7] },
}

async function named(user: User, name: string) {
  const { vivarium } = await vivariumWithLog({}, user)
  await vivarium.merge({ name }).save()
  return vivarium
}

test.group('Routine: assistants', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())
  group.each.setup(() => serveClients({ [CLIENT_ID]: clientDocument() }))
  group.each.teardown(() => restoreClients())

  test('RTN-33 create_recurring_task then list_recurring_tasks return the task with its recurrence, its summary, its due date and its mark; create_planned_entry without dueOn creates an undated planned entry', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { vivarium } = await vivariumWithLog({}, user)
    const { token } = await connectApp(user)

    const created = await callTool(client, token, 'create_recurring_task', {
      vivariumId: vivarium.id,
      ...WATER_CHANGE,
    })
    assert.isFalse(created.isError, created.text)
    const expected = {
      id: created.data.id,
      category: { code: 'water_change', label: 'Water change' },
      volumeLiters: 15,
      comment: null,
      instructions: null,
      title: 'Water change · 15 L',
      recurrence: {
        frequency: 'week',
        interval: 1,
        weekdays: [7],
        monthDay: null,
        monthWeek: null,
      },
      summary: 'Every Sunday',
      startsOn: '2026-12-09',
      endsOn: null,
      ended: false,
      lastDoneAt: null,
      dueOn: '2026-12-13',
      mark: 'upcoming',
      overdueDays: 0,
    }
    assert.deepEqual(created.data, expected)
    const listed = await callTool(client, token, 'list_recurring_tasks', {
      vivariumId: vivarium.id,
    })
    assert.deepEqual(listed.data, { recurringTasks: [expected] })

    const planned = await callTool(client, token, 'create_planned_entry', {
      vivariumId: vivarium.id,
      category: 'maintenance',
      task: 'Pump',
    })
    assert.isFalse(planned.isError, planned.text)
    assert.deepInclude(planned.data, { dueOn: null, mark: null, title: 'Pump' })
    const plannedList = await callTool(client, token, 'list_planned_entries', {
      vivariumId: vivarium.id,
    })
    assert.equal(JSON.stringify(plannedList.data).includes(planned.data.id), true)
    const stored = await PlannedEntry.findOrFail(planned.data.id)
    assert.isNull(stored.dueOn)
  })

  test('RTN-34 update_recurring_task and update_planned_entry refuse a category change, an empty text, a field of another category and no argument; update_planned_entry refuses a past date', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumWithLog({}, user)
    const { token } = await connectApp(user)
    const task = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Filter' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-12-09' }
    )
    const entry = await storePlanned(
      vivarium,
      { category: 'maintenance', task: 'Pump' },
      '2026-12-20'
    )

    for (const [name, ids] of [
      ['update_recurring_task', { recurringTaskId: task.id }],
      ['update_planned_entry', { plannedEntryId: entry.id }],
    ] as const) {
      const update = (args: Record<string, unknown>) =>
        callTool(client, token, name, { vivariumId: vivarium.id, ...ids, ...args })
      const refusals = [
        await update({ category: 'pruning' }),
        await update({ task: '  ' }),
        await update({ volumeLiters: 10 }),
        await update({}),
        await update({ category: 'maintenance' }),
      ]
      assert.deepEqual(
        refusals.map(({ isError }) => isError),
        [true, true, true, true, true],
        name
      )
      assert.equal(refusals[4].text, 'Indiquez au moins un champ à modifier.')
      assert.equal(
        refusals[0].text,
        'La catégorie ne change pas : créez une autre tâche ou une autre prévision.'
      )
      assert.equal(refusals[3].text, 'Indiquez au moins un champ à modifier.')
      /**
       * The same category is accepted.
       */
      const same = await update({ category: 'maintenance', comment: 'Rinse' })
      assert.isFalse(same.isError, same.text)
    }
    const past = await callTool(client, token, 'update_planned_entry', {
      vivariumId: vivarium.id,
      plannedEntryId: entry.id,
      dueOn: '2026-12-08',
    })
    assert.isTrue(past.isError)

    await task.refresh()
    await entry.refresh()
    assert.deepEqual(
      [task.category, task.task, task.volumeLiters, task.comment],
      ['maintenance', 'Filter', null, 'Rinse']
    )
    assert.deepEqual(
      [entry.category, entry.task, entry.dueDate, entry.comment],
      ['maintenance', 'Pump', '2026-12-20', 'Rinse']
    )
  })

  test('RTN-35 create_log_entry with recurringTaskId links the entry, with plannedEntryId replaces the planned entry, and refuses both or another category; update_log_entry links an entry', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { vivarium } = await vivariumWithLog({}, user)
    const { token } = await connectApp(user)
    const task = await storeTask(
      vivarium,
      { category: 'water_change' },
      { frequency: 'week', weekdays: [3], startsOn: '2026-12-01' }
    )
    const entry = await storePlanned(vivarium, { category: 'pruning' })
    const create = (args: Record<string, unknown>) =>
      callTool(client, token, 'create_log_entry', { vivariumId: vivarium.id, ...args })

    const both = await create({
      category: 'water_change',
      volumeLiters: 15,
      recurringTaskId: task.id,
      plannedEntryId: entry.id,
    })
    assert.isTrue(both.isError)
    const otherTask = await create({ category: 'pruning', recurringTaskId: task.id })
    assert.isTrue(otherTask.isError)
    const otherPlanned = await create({
      category: 'water_change',
      volumeLiters: 15,
      plannedEntryId: entry.id,
    })
    assert.isTrue(otherPlanned.isError)
    assert.lengthOf(await LogEntry.all(), 0)

    const linked = await create({
      category: 'water_change',
      volumeLiters: 15,
      recurringTaskId: task.id,
    })
    assert.isFalse(linked.isError, linked.text)
    const stored = await LogEntry.findOrFail(linked.data.id)
    assert.equal(stored.recurringTaskId, task.id)
    const tasks = await callTool(client, token, 'list_recurring_tasks', {
      vivariumId: vivarium.id,
    })
    assert.equal(tasks.data.recurringTasks[0].dueOn, '2026-12-16')

    const replaced = await create({ category: 'pruning', plannedEntryId: entry.id })
    assert.isFalse(replaced.isError, replaced.text)
    assert.isNull(await PlannedEntry.find(entry.id))
    assert.lengthOf(await LogEntry.all(), 2)

    /**
     * update_log_entry links an entry and keeps the link when omitted; it
     * refuses a task of another category, and finds none of another
     * vivarium or with an id that is not one.
     */
    const unlinked = await create({ category: 'water_change', volumeLiters: 10 })
    const update = (args: Record<string, unknown>) =>
      callTool(client, token, 'update_log_entry', {
        vivariumId: vivarium.id,
        entryId: unlinked.data.id,
        ...args,
      })
    const pruning = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'week', weekdays: [3], startsOn: '2026-12-01' }
    )
    const { vivarium: other } = await vivariumWithLog({}, user)
    const foreign = await storeTask(
      other,
      { category: 'water_change' },
      { frequency: 'week', weekdays: [3], startsOn: '2026-12-01' }
    )
    const otherCategory = await update({ recurringTaskId: pruning.id })
    assert.isTrue(otherCategory.isError)
    for (const recurringTaskId of [foreign.id, 'not-an-id']) {
      const refused = await update({ recurringTaskId })
      assert.equal(refused.text, 'Task not found.', recurringTaskId)
    }
    const before = await LogEntry.findOrFail(unlinked.data.id)
    assert.isNull(before.recurringTaskId)
    const link = await update({ recurringTaskId: task.id })
    assert.isFalse(link.isError, link.text)
    const kept = await update({ volumeLiters: 12 })
    assert.isFalse(kept.isError, kept.text)
    const after = await LogEntry.findOrFail(unlinked.data.id)
    assert.equal(after.recurringTaskId, task.id)
  })

  test('RTN-36 list_vivariums returns dueTasks in the order of the "To do" line, empty when archived, with a constant number of queries', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { token } = await connectApp(user)
    const add = async (name: string) => {
      const vivarium = await named(user, name)
      const task = await storeTask(
        vivarium,
        { category: 'maintenance', task: 'Filter' },
        { frequency: 'day', interval: 2, startsOn: '2026-12-01' }
      )
      await storeLinked(vivarium, task, '2026-12-05T10:00:00Z')
      await storePlanned(vivarium, { category: 'pruning' }, '2026-12-09')
      await storePlanned(vivarium, { category: 'maintenance', task: 'Pump' }, '2026-12-04')
      await storePlanned(vivarium, { category: 'maintenance', task: 'Later' }, '2026-12-20')
      return vivarium
    }
    const list = () => callTool(client, token, 'list_vivariums')
    const dueTasks = async () => {
      const { data } = await list()
      return Object.fromEntries(
        (
          data.vivariums as {
            name: string
            dueTasks: { kind: string; title: string; dueOn: string; overdueDays: number }[]
          }[]
        ).map(({ name, dueTasks: tasks }) => [
          name,
          tasks.map(
            ({ kind, title, dueOn, overdueDays }) => `${kind} ${title} ${dueOn} ${overdueDays}`
          ),
        ])
      )
    }

    await add('First')
    /**
     * The first call also records the use of the connected app.
     */
    await countQueries(list)
    const withOne = await countQueries(list)
    const archived = await add('Archived')
    await archived.merge({ archivedAt: DateTime.now() }).save()
    for (const name of ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']) {
      await add(name)
    }

    assert.equal(await countQueries(list), withOne)
    const listed = await dueTasks()
    assert.deepEqual(listed.First, [
      'planned Pump 2026-12-04 5',
      'recurring Filter 2026-12-07 2',
      'planned Pruning 2026-12-09 0',
    ])
    assert.deepEqual(listed.Archived, [])
    assert.deepEqual(listed.I, listed.First)
  })

  test('RTN-37 no tool deletes a recurring task nor drops a planned entry', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { token } = await connectApp(user)

    const tools = await listTools(client, token)

    assert.includeMembers(tools, [...WRITE_TOOLS, ...READ_TOOLS])
    assert.deepEqual(
      tools.filter((name) => /delete|remove|drop|^end|_end/.test(name)),
      []
    )
  })

  test('RTN-45 list_agenda without vivariumId lists the vivariums in service, what is due then the days to today + 13, up to the last day of 9999, and checks its period in the language of the user', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { token } = await connectApp(user)
    const own = await named(user, 'Own')
    await storePlanned(own, { category: 'pruning' }, '2026-12-08')
    await storeTask(
      own,
      { category: 'maintenance', task: 'Filter' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-12-09' }
    )
    const owner = await UserFactory.create()
    const shared = await named(owner, 'Shared')
    await VivariumMember.create({ vivariumId: shared.id, userId: user.id })
    await storePlanned(shared, { category: 'maintenance', task: 'Pump' }, '2026-12-10')
    const archived = await named(user, 'Archived')
    await storePlanned(archived, { category: 'pruning' }, '2026-12-08')
    await archived.merge({ archivedAt: DateTime.now() }).save()
    const { vivarium: measured } = await vivariumTracking(['ph'], user)
    await measured.merge({ name: 'Measured' }).save()
    await storeMeasures(measured, '2026-11-29T12:00:00Z', { ph: 7 })
    const { vivarium: dueLater } = await vivariumTracking(['kh'], user)
    await dueLater.merge({ name: 'Later' }).save()
    await storeMeasures(dueLater, '2026-11-25T19:00:00Z', { kh: 6 })
    const agenda = (args: Record<string, unknown> = {}) =>
      callTool(client, token, 'list_agenda', args)
    type Item = {
      kind: string
      vivariumName: string
      projected?: boolean
      recurringTask?: { title: string }
      plannedEntry?: { title: string }
      codes?: string[]
      code?: string
      status?: string | null
      dueAt?: { utc: string; local: string }
    }
    const label = (item: Item) =>
      `${item.vivariumName} ${item.kind}${item.projected ? ' projected' : ''} ${
        item.recurringTask?.title ??
        item.plannedEntry?.title ??
        item.codes?.join(',') ??
        `${item.code} ${item.status} ${item.dueAt?.local}`
      }`

    const { data } = await agenda()

    assert.equal(data.from, '2026-12-09')
    assert.equal(data.to, '2026-12-22')
    assert.deepEqual((data.due as Item[]).map(label), [
      'Own planned Taille',
      'Later measure kh null 2026-12-09T19:00',
    ])
    assert.deepEqual(
      (data.days as { date: string; items: Item[] }[]).map(
        ({ date, items }) => `${date}: ${items.map(label).join(' | ')}`
      ),
      [
        '2026-12-10: Shared planned Pump',
        '2026-12-13: Measured measures ph | Own recurring Filter',
        '2026-12-20: Own recurring projected Filter',
      ]
    )
    assert.notInclude(JSON.stringify(data), 'Archived')
    const later = await agenda({ from: '2026-12-13', to: '2026-12-20' })
    assert.notProperty(later.data, 'due')
    assert.deepEqual(
      later.data.days.map(({ date }: { date: string }) => date),
      ['2026-12-13', '2026-12-20']
    )

    const tooLong = await agenda({ from: '2026-12-09', to: '2027-03-11' })
    assert.equal(tooLong.text, 'La période ne peut pas dépasser 92 jours.')
    const quarter = await agenda({ from: '2026-12-09', to: '2027-03-10' })
    assert.isFalse(quarter.isError, quarter.text)
    const inverted = await agenda({ from: '2026-12-12', to: '2026-12-10' })
    assert.isTrue(inverted.isError)
    const lastDays = await agenda({ from: '9999-12-25', to: '9999-12-31' })
    assert.deepEqual(
      lastDays.data.days.map(({ date }: { date: string }) => date),
      ['9999-12-26']
    )
    const yesterday = await agenda({ from: '2026-12-08' })
    assert.equal(
      yesterday.text,
      "La période ne peut pas commencer avant aujourd'hui : le passé est dans le journal (list_log_entries)."
    )
  })

  test('RTN-57 the tools of the routine: hidden from a read-only app, "tank not found" on a vivarium not seen, refused on an archived one, "not found" for a wrong id', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const reader = await UserFactory.create()
    const readOnly = await connectApp(reader, ['read'])
    const readTools = await listTools(client, readOnly.token)
    assert.includeMembers(readTools, READ_TOOLS)
    assert.notIncludeMembers(readTools, WRITE_TOOLS)

    const { token } = await connectApp(user)
    const { vivarium: foreign } = await vivariumWithLog()
    const foreignTask = await storeTask(
      foreign,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const foreignEntry = await storePlanned(foreign, { category: 'pruning' })
    const calls: [string, Record<string, unknown>][] = [
      ['list_recurring_tasks', {}],
      ['list_planned_entries', {}],
      ['list_agenda', {}],
      ['create_recurring_task', { ...WATER_CHANGE }],
      ['update_recurring_task', { recurringTaskId: foreignTask.id, comment: 'x' }],
      ['create_planned_entry', { category: 'pruning' }],
      ['update_planned_entry', { plannedEntryId: foreignEntry.id, comment: 'x' }],
    ]
    for (const [name, args] of calls) {
      const result = await callTool(client, token, name, { vivariumId: foreign.id, ...args })
      assert.equal(result.text, 'Tank not found.', name)
    }
    const empty = await callTool(client, token, 'list_agenda', { vivariumId: '' })
    assert.equal(empty.text, 'Tank not found.')

    const { vivarium: archived } = await vivariumWithLog({}, user)
    const task = await storeTask(
      archived,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const entry = await storePlanned(archived, { category: 'pruning' })
    await archived.merge({ archivedAt: DateTime.now() }).save()
    for (const [name, args] of [
      ...calls.slice(3).map(([tool, toolArgs]) => [
        tool,
        {
          ...toolArgs,
          ...('recurringTaskId' in toolArgs && { recurringTaskId: task.id }),
          ...('plannedEntryId' in toolArgs && { plannedEntryId: entry.id }),
        },
      ]),
      ['create_log_entry', { category: 'pruning', recurringTaskId: task.id }],
      ['create_log_entry', { category: 'pruning', plannedEntryId: entry.id }],
    ] as [string, Record<string, unknown>][]) {
      const result = await callTool(client, token, name, { vivariumId: archived.id, ...args })
      assert.isTrue(result.isError, name)
    }
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', archived.id), 1)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', archived.id), 1)
    assert.lengthOf(await LogEntry.query().where('vivarium_id', archived.id), 0)
    await task.refresh()
    assert.isNull(task.comment)

    const { vivarium } = await vivariumWithLog({}, user)
    const removed = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const dropped = await storePlanned(vivarium, { category: 'pruning' })
    await removed.delete()
    await dropped.delete()
    for (const id of ['not-a-uuid', foreignTask.id, removed.id]) {
      for (const [name, args] of [
        ['update_recurring_task', { recurringTaskId: id, comment: 'x' }],
        ['create_log_entry', { category: 'pruning', recurringTaskId: id }],
      ] as const) {
        const result = await callTool(client, token, name, { vivariumId: vivarium.id, ...args })
        assert.equal(result.text, 'Task not found.', `${name} ${id}`)
      }
    }
    for (const id of ['not-a-uuid', foreignEntry.id, dropped.id]) {
      for (const [name, args] of [
        ['update_planned_entry', { plannedEntryId: id, comment: 'x' }],
        ['create_log_entry', { category: 'pruning', plannedEntryId: id }],
      ] as const) {
        const result = await callTool(client, token, name, { vivariumId: vivarium.id, ...args })
        assert.equal(result.text, 'Planned entry not found.', `${name} ${id}`)
      }
    }
    assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 0)
  })

  test('RTN-61 the routine tools save and return the instructions, but on a projection, and create_log_entry does not copy them', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const instructions = 'Reserved syringe. On water change days: on the roots.'

    const task = await callTool(client, token, 'create_recurring_task', {
      vivariumId: vivarium.id,
      category: 'product',
      productName: 'Flourish Excel',
      comment: 'In the tank',
      instructions,
      recurrence: { frequency: 'day', interval: 1 },
    })
    assert.isFalse(task.isError, task.text)
    assert.include(task.data, { comment: 'In the tank', instructions })
    const planned = await callTool(client, token, 'create_planned_entry', {
      vivariumId: vivarium.id,
      category: 'maintenance',
      instructions: 'Unplug it first',
      dueOn: '2026-12-10',
    })
    assert.isFalse(planned.isError, planned.text)
    assert.equal(planned.data.instructions, 'Unplug it first')

    const tasks = await callTool(client, token, 'list_recurring_tasks', { vivariumId: vivarium.id })
    assert.equal(tasks.data.recurringTasks[0].instructions, instructions)
    const entries = await callTool(client, token, 'list_planned_entries', {
      vivariumId: vivarium.id,
    })
    assert.equal(entries.data.plannedEntries[0].instructions, 'Unplug it first')

    const agenda = await callTool(client, token, 'list_agenda', { vivariumId: vivarium.id })
    const items = [
      ...agenda.data.due,
      ...agenda.data.days.flatMap(({ items: dayItems }: { items: unknown[] }) => dayItems),
    ]
    const lines = items
      .filter(({ kind }: { kind: string }) => kind !== 'measure' && kind !== 'measures')
      .map(
        (item: any) =>
          `${item.projected ? 'projection' : item.kind} ${(item.recurringTask ?? item.plannedEntry).instructions}`
      )
    assert.sameMembers(
      [...new Set(lines)],
      [`recurring ${instructions}`, 'planned Unplug it first', 'projection null']
    )

    const done = await callTool(client, token, 'create_log_entry', {
      vivariumId: vivarium.id,
      category: 'product',
      productName: 'Flourish Excel',
      recurringTaskId: task.data.id,
    })
    assert.isFalse(done.isError, done.text)
    const entry = await LogEntry.findByOrFail('vivarium_id', vivarium.id)
    assert.isNull(entry.comment)
    assert.notInclude(JSON.stringify(entry.$attributes), instructions)
  })

  test('RTN-62 update_recurring_task and update_planned_entry remove the comment or the instructions with null, never with an empty text, and not the comment of a note', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const daily = { frequency: 'day', startsOn: '2026-12-09' } as const
    const task = await storeTask(
      vivarium,
      {
        category: 'product',
        productName: 'Excel',
        comment: 'In the tank',
        instructions: 'Syringe',
      },
      daily
    )
    const entry = await storePlanned(vivarium, {
      category: 'maintenance',
      task: 'Pump',
      comment: 'Impeller',
      instructions: 'Unplug it',
    })
    const noteTask = await storeTask(vivarium, { category: 'note', comment: 'Look' }, daily)
    const note = await storePlanned(vivarium, { category: 'note', comment: 'Look' })
    const rows = [task, entry, noteTask, note]
    const texts = async () => {
      await Promise.all(rows.map((row) => row.refresh()))
      return rows.map((row) => `${row.comment} ${row.instructions}`)
    }
    const update = (row: RecurringTask | PlannedEntry, args: Record<string, unknown>) =>
      row instanceof RecurringTask
        ? callTool(client, token, 'update_recurring_task', {
            vivariumId: vivarium.id,
            recurringTaskId: row.id,
            ...args,
          })
        : callTool(client, token, 'update_planned_entry', {
            vivariumId: vivarium.id,
            plannedEntryId: row.id,
            ...args,
          })

    for (const row of [task, entry]) {
      for (const [field, text] of [
        ['comment', ''],
        ['instructions', '  '],
      ] as const) {
        const refused = await update(row, { [field]: text })
        assert.equal(refused.text, `${field}: send null to remove it, not an empty text.`)
      }
    }
    for (const row of [noteTask, note]) {
      const refused = await update(row, { comment: null })
      assert.isTrue(refused.isError)
    }
    const unchanged = ['In the tank Syringe', 'Impeller Unplug it', 'Look null', 'Look null']
    assert.deepEqual(await texts(), unchanged)

    for (const row of [task, entry]) {
      const cleared = await update(row, { instructions: null })
      assert.isFalse(cleared.isError, cleared.text)
      assert.isNull(cleared.data.instructions)
    }
    assert.deepEqual(await texts(), ['In the tank null', 'Impeller null', 'Look null', 'Look null'])
    for (const row of [task, entry]) {
      const cleared = await update(row, { comment: null })
      assert.isFalse(cleared.isError, cleared.text)
    }
    assert.deepEqual(await texts(), ['null null', 'null null', 'Look null', 'Look null'])
    assert.equal(task.productName, 'Excel')
    assert.equal(entry.task, 'Pump')
  })
})
