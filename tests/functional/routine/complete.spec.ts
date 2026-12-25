import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import LogEntry from '#models/log_entry'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { vivariumTracking } from '#tests/helpers/measures'
import { fieldErrors, renderedPage } from '#tests/helpers/responses'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { waitForLockWaiters } from '#tests/helpers/locks'
import {
  logEntries,
  postEntry,
  putEntry,
  reloadedProp,
  storeEntry,
  vivariumWithLog,
} from '#tests/helpers/log'
import { activityPage, activityUrl, renderedEntries } from '#tests/helpers/activity'
import {
  sendForm,
  stateOf,
  storeLinked,
  storePlanned,
  storeTask,
  tasksUrl,
  todoPage,
} from '#tests/helpers/routine'

/**
 * Completing a recurring task or a planned entry by a log entry, and the
 * "Completes" field of the log (docs/features/15-routine.md, "Réaliser",
 * "Rattacher une entrée du journal").
 */

const NOW = '2026-12-13T12:00:00Z'
const OCCURRED_AT = '2026-12-13T09:00'

/**
 * Submits the form of a new entry from the "To do" page, as "Done" does.
 */
function postFromTodo(
  client: Parameters<typeof postEntry>[0],
  user: Parameters<typeof postEntry>[1],
  vivarium: Parameters<typeof postEntry>[2],
  form: Record<string, string | null>
) {
  return postEntry(client, user, vivarium, { occurredAt: OCCURRED_AT, ...form }, { from: 'todo' })
}

async function linksOf(vivarium: { id: string }) {
  const entries = await LogEntry.query().where('vivarium_id', vivarium.id).orderBy('occurred_at')
  return entries.map(({ category, recurringTaskId }) => `${category} ${recurringTaskId ?? 'none'}`)
}

test.group('Routine: completing', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('RTN-16 "Done" on a recurring task creates an entry linked to it, by the user, and moves its due date on', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const pump = await storeTask(
      vivarium,
      { category: 'maintenance', comment: 'Rinse the impeller' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-12-01' }
    )
    await storeTask(
      vivarium,
      { category: 'maintenance' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-12-01' }
    )
    assert.match(await stateOf(client, user, vivarium, pump.id), /^2026-12-06 overdue:7/)

    const response = await postFromTodo(client, user, vivarium, {
      category: 'maintenance',
      task: 'Pump',
      comment: 'Rinse the impeller',
      recurringTaskId: pump.id,
    })

    response.assertStatus(302)
    response.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'Entry added to the log.',
    })
    const entry = await LogEntry.findByOrFail('vivarium_id', vivarium.id)
    assert.equal(entry.recurringTaskId, pump.id)
    assert.equal(entry.authorId, user.id)
    assert.equal(entry.comment, 'Rinse the impeller')
    assert.match(await stateOf(client, user, vivarium, pump.id), /^2026-12-20 upcoming:7/)
  })

  test('RTN-17 "Done" on a planned entry creates the entry and deletes it, and a planned entry deleted meanwhile is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const chosen = await storePlanned(
      vivarium,
      { category: 'maintenance', task: 'Filter' },
      '2026-12-13'
    )
    const other = await storePlanned(
      vivarium,
      { category: 'maintenance', task: 'Filter' },
      '2026-12-12'
    )

    const response = await postFromTodo(client, user, vivarium, {
      category: 'maintenance',
      task: 'Filter',
      plannedEntryId: chosen.id,
    })

    response.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
    assert.isNull(await PlannedEntry.find(chosen.id))
    assert.isNotNull(await PlannedEntry.find(other.id))
    assert.deepEqual(await linksOf(vivarium), ['maintenance none'])

    const again = await postFromTodo(client, user, vivarium, {
      category: 'maintenance',
      task: 'Filter',
      plannedEntryId: chosen.id,
    })
    assert.deepEqual(fieldErrors(again, 'plannedEntryId'), ['This planned entry no longer exists.'])
    assert.deepEqual(await linksOf(vivarium), ['maintenance none'])
  })

  test('RTN-18 completing a water change planned without volume, without entering one, is refused by the rules of the log', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const planned = await storePlanned(vivarium, { category: 'water_change' }, '2026-12-13')

    const response = await postFromTodo(client, user, vivarium, {
      category: 'water_change',
      plannedEntryId: planned.id,
    })

    assert.isNotEmpty(fieldErrors(response, 'volumeLiters'))
    assert.isNotNull(await PlannedEntry.find(planned.id))
    assert.deepEqual(await linksOf(vivarium), [])
  })

  test('RTN-19 a task of another vivarium, of another category or unknown is refused on the field, and the database refuses such links', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const foreign = await storeTask(
      other,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const maintenance = await storeTask(
      vivarium,
      { category: 'maintenance' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )

    for (const [id, message] of [
      [foreign.id, 'This task no longer exists.'],
      [maintenance.id, 'Choose a task or a planned entry of the category of the entry.'],
      ['01a25c98-4a3d-76d9-b165-a12692854ff9', 'This task no longer exists.'],
    ]) {
      const response = await postFromTodo(client, user, vivarium, {
        category: 'pruning',
        recurringTaskId: id,
      })
      assert.deepEqual(fieldErrors(response, 'recurringTaskId'), [message])
    }
    assert.deepEqual(await linksOf(vivarium), [])

    for (const [task, category] of [
      [foreign, 'pruning'],
      [maintenance, 'pruning'],
    ] as const) {
      const error = await db
        .transaction((trx) =>
          trx.table('log_entries').insert({
            id: crypto.randomUUID(),
            vivarium_id: vivarium.id,
            category,
            occurred_at: new Date(),
            recurring_task_id: task.id,
            created_at: new Date(),
            updated_at: new Date(),
          })
        )
        .then(() => null)
        .catch((caught: Error) => caught)
      assert.match(String(error?.message), /log_entries_recurring_task_foreign/)
    }
  })

  test('RTN-20 changing the category of a linked entry removes its link; deleting a task keeps its entries, without link', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const moved = await storeLinked(vivarium, task, '2026-12-10T10:00:00Z', user)
    await storeLinked(vivarium, task, '2026-12-11T10:00:00Z', user)

    const response = await putEntry(client, user, vivarium, moved.id, {
      category: 'note',
      occurredAt: '2026-12-10T10:00',
      comment: 'Not a pruning',
    })
    response.assertStatus(303)
    assert.deepEqual(await linksOf(vivarium), ['note none', `pruning ${task.id}`])

    const deleted = await sendForm(client, user, 'delete', tasksUrl(vivarium, task))
    deleted.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
    assert.isNull(await RecurringTask.find(task.id))
    assert.deepEqual(await linksOf(vivarium), ['note none', 'pruning none'])
  })

  test('RTN-21 an entry without link, whatever its text, does not move a task on', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Filter' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-12-01' }
    )
    const before = await stateOf(client, user, vivarium, task.id)

    const response = await postEntry(client, user, vivarium, {
      category: 'maintenance',
      occurredAt: OCCURRED_AT,
      task: 'Filter',
    })

    response.assertStatus(302)
    assert.deepEqual(await linksOf(vivarium), ['maintenance none'])
    assert.equal(await stateOf(client, user, vivarium, task.id), before)
  })

  test('RTN-22 the pages with the form of a log entry receive the tasks and planned entries of the vivarium only, each planned entry with its mark, none when archived', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const { vivarium: other } = await vivariumWithLog({}, user)
    const task = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Filter' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const planned = await storePlanned(
      vivarium,
      { category: 'product', productName: 'Prime' },
      '2026-12-12'
    )
    await storeTask(other, { category: 'pruning' }, { frequency: 'day', startsOn: '2026-12-01' })
    await storePlanned(other, { category: 'pruning' })
    const pages = [
      [activityUrl(vivarium), 'activity/index'],
      [`/vivariums/${vivarium.id}`, 'vivariums/show'],
      [`/vivariums/${vivarium.id}/charts/ph`, 'charts/show'],
      [`/vivariums/${vivarium.id}/todo`, 'todo/index'],
    ]
    const options = (url: string, component: string, prop: string) =>
      reloadedProp<Record<string, unknown>[]>(client, user, url, component, prop)

    for (const [url, component] of pages) {
      const rendered = await client.get(url).loginAs(user)
      rendered.assertStatus(200)
      assert.isNotEmpty(renderedPage(rendered))

      const tasks = await options(url, component, 'recurringTaskOptions')
      const plannedEntries = await options(url, component, 'plannedEntryOptions')
      assert.deepEqual(
        tasks.map(({ id, category, title, task: name, ended }) => ({
          id,
          category,
          title,
          name,
          ended,
        })),
        [{ id: task.id, category: 'maintenance', title: 'Filter', name: 'Filter', ended: false }],
        url
      )
      assert.deepEqual(
        plannedEntries.map(({ id, title, productName, dueOn, mark }) => ({
          id,
          title,
          productName,
          dueOn,
          mark,
        })),
        [
          {
            id: planned.id,
            title: 'Prime',
            productName: 'Prime',
            dueOn: '2026-12-12',
            mark: { status: 'overdue', days: 1 },
          },
        ],
        url
      )
    }

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    for (const [url, component] of pages) {
      assert.deepEqual(await options(url, component, 'recurringTaskOptions'), [], url)
      assert.deepEqual(await options(url, component, 'plannedEntryOptions'), [], url)
    }
  })

  test('RTN-39 an entry of the log page completes a planned entry; one of another vivarium, of another category, deleted, with a task or on edit is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const planned = await storePlanned(vivarium, { category: 'pruning' })
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const foreign = await storePlanned(other, { category: 'pruning' })
    const product = await storePlanned(vivarium, { category: 'product' })
    const pruning = { category: 'pruning', occurredAt: OCCURRED_AT }
    const fromLog = { from: 'activity', activity: 'tab=log' }

    for (const [form, field, message] of [
      [{ plannedEntryId: foreign.id }, 'plannedEntryId', 'This planned entry no longer exists.'],
      [
        { plannedEntryId: product.id },
        'plannedEntryId',
        'Choose a task or a planned entry of the category of the entry.',
      ],
      [
        { plannedEntryId: planned.id, recurringTaskId: task.id },
        'plannedEntryId',
        'Choose a task or a planned entry, not both',
      ],
    ] as const) {
      const refused = await postEntry(client, user, vivarium, { ...pruning, ...form }, fromLog)
      assert.deepEqual(fieldErrors(refused, field), [message], JSON.stringify(form))
    }
    assert.deepEqual(await linksOf(vivarium), [])

    const response = await postEntry(
      client,
      user,
      vivarium,
      { ...pruning, plannedEntryId: planned.id },
      fromLog
    )
    response.assertHeader('location', `${activityUrl(vivarium)}?tab=log`)
    assert.isNull(await PlannedEntry.find(planned.id))
    assert.deepEqual(await linksOf(vivarium), ['pruning none'])

    const deleted = await postEntry(
      client,
      user,
      vivarium,
      { ...pruning, plannedEntryId: planned.id },
      fromLog
    )
    assert.deepEqual(fieldErrors(deleted, 'plannedEntryId'), [
      'This planned entry no longer exists.',
    ])
    assert.deepEqual(await linksOf(vivarium), ['pruning none'])

    const [entry] = await LogEntry.query().where('vivarium_id', vivarium.id)
    const edited = await putEntry(client, user, vivarium, entry.id, {
      category: 'pruning',
      occurredAt: OCCURRED_AT,
      plannedEntryId: foreign.id,
    })
    assert.isNotEmpty(fieldErrors(edited, 'plannedEntryId'))
  })

  test('RTN-23 the log shows the repeat icon on a linked entry, and not on another', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    await storeLinked(vivarium, task, '2026-12-12T10:00:00Z', user)
    await storeEntry(vivarium, user, 'pruning', '2026-12-11T10:00:00Z')

    const entries = await logEntries(client, user, vivarium)
    assert.deepEqual(
      entries.map(({ recurringTaskId }) => recurringTaskId),
      [task.id, null]
    )
    const rendered = renderedEntries(await activityPage(client, user, vivarium))
    assert.lengthOf(rendered, 2)
    assert.include(rendered[0], 'Completes a task of the routine')
    assert.notInclude(rendered[1], 'Completes a task of the routine')
  })

  test('RTN-56 the "Completes" field is told which tasks have ended, and an ended task shows when it ended', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const ended = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Treatment' },
      { frequency: 'day', startsOn: '2026-12-01', endsOn: '2026-12-05' }
    )
    const running = await storeTask(
      vivarium,
      { category: 'maintenance' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )

    const url = `/vivariums/${vivarium.id}/todo?tab=routine`
    const options = await reloadedProp<{ id: string; ended: boolean }[]>(
      client,
      user,
      url,
      'todo/index',
      'recurringTaskOptions'
    )

    assert.deepEqual(
      options.map(({ id, ended: isEnded }) => [id, isEnded]),
      [
        [running.id, false],
        [ended.id, true],
      ]
    )
    const rendered = await client.get(url).loginAs(user)
    assert.include(renderedPage(rendered), 'Ended on Saturday, December 5')
  })

  test('RTN-60 the "To do" page and the global agenda get the instructions of tasks and planned entries, none for a projection, and "Done" does not copy them', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      {
        category: 'product',
        productName: 'Flourish Excel',
        comment: 'In the tank',
        instructions: 'Reserved syringe',
      },
      { frequency: 'day', startsOn: '2026-12-13' }
    )
    await storePlanned(
      vivarium,
      { category: 'maintenance', task: 'Pump', instructions: 'Unplug it first' },
      '2026-12-14'
    )

    type Item = { kind: string; task: any; entry: any }
    const instructionsOf = (props: Record<string, unknown>) => {
      const lines = [
        ...(props.agendaDue as Item[]),
        ...[props.agendaWeek, props.agendaLater].flatMap((days) =>
          (days as { items: Item[] }[]).flatMap((day) => day.items)
        ),
      ]
        .filter((item) => item.task ?? item.entry)
        .map((item) => `${item.kind} ${(item.task ?? item.entry).instructions}`)
      return [...new Set(lines)]
    }
    const expected = ['recurring Reserved syringe', 'planned Unplug it first', 'projection null']

    const todo = await todoPage(client, user, vivarium)
    assert.sameMembers(instructionsOf(todo.inertiaProps), expected)
    const agenda = await client.get('/agenda').withInertia().loginAs(user)
    assert.sameMembers(instructionsOf(agenda.inertiaProps), expected)
    const routine = await todoPage(client, user, vivarium, '?tab=routine')
    assert.equal((routine.inertiaProps.recurringTasks as any[])[0].instructions, 'Reserved syringe')
    const planned = await todoPage(client, user, vivarium, '?tab=planned')
    assert.equal((planned.inertiaProps.plannedEntries as any[])[0].instructions, 'Unplug it first')

    /**
     * Rendered by the server: once on the due task, never on its
     * projections; cut to two lines in the agenda, whole on the tabs.
     */
    const lines = async (url: string) => {
      const html = renderedPage(await client.get(url).loginAs(user))
      return [...html.matchAll(/<p[^>]*data-instructions[^>]*>([^<]*)<\/p>/g)].map(
        ([tag, text]) => `${tag.includes('line-clamp-2') ? 'cut' : 'whole'} ${text.trim()}`
      )
    }
    const todoUrl = `/vivariums/${vivarium.id}/todo`
    assert.sameMembers(await lines(todoUrl), ['cut Reserved syringe', 'cut Unplug it first'])
    assert.sameMembers(await lines('/agenda'), ['cut Reserved syringe', 'cut Unplug it first'])
    assert.deepEqual(await lines(`${todoUrl}?tab=routine`), ['whole Reserved syringe'])
    assert.deepEqual(await lines(`${todoUrl}?tab=planned`), ['whole Unplug it first'])

    const response = await postFromTodo(client, user, vivarium, {
      category: 'product',
      productName: 'Flourish Excel',
      comment: 'In the tank',
      recurringTaskId: task.id,
    })
    response.assertStatus(302)
    const entry = await LogEntry.findByOrFail('vivarium_id', vivarium.id)
    assert.equal(entry.comment, 'In the tank')
    assert.notInclude(JSON.stringify(entry.$attributes), 'Reserved syringe')
  })
})

/**
 * A task deleted while an entry linked to it is being saved, on several
 * connections: the database is emptied by truncation (docs/architecture.md).
 */
test.group('Routine: completing on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())
  group.teardown(() => testUtils.db().seed())

  test('RTN-19 a task deleted while the entry is saved is refused on the field, without server error', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { vivarium } = await vivariumWithLog({}, user)
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )

    const deleting = await db.transaction()
    let response
    try {
      await deleting.from('recurring_tasks').where('id', task.id).delete()
      const sent = Promise.resolve(
        postFromTodo(client, user, vivarium, { category: 'pruning', recurringTaskId: task.id })
      )
      await waitForLockWaiters(1)
      await deleting.commit()
      response = await sent
    } finally {
      if (!deleting.isCompleted) await deleting.rollback()
    }

    assert.deepEqual(fieldErrors(response, 'recurringTaskId'), ['This task no longer exists.'])
    assert.deepEqual(await linksOf(vivarium), [])
  })

  test('RTN-19 an entry linked to a task, edited while the task is deleted, gives no server error', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { vivarium } = await vivariumWithLog({}, user)
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const entry = await storeLinked(vivarium, task, '2026-12-08T09:00:00Z', user)

    const blocker = await db.transaction()
    let responses
    try {
      await blocker.rawQuery('select id from recurring_tasks where id = ? for update', [task.id])
      const sent = Promise.all([
        Promise.resolve(sendForm(client, user, 'delete', tasksUrl(vivarium, task))),
        Promise.resolve(
          putEntry(client, user, vivarium, entry.id, {
            category: 'pruning',
            occurredAt: OCCURRED_AT,
            recurringTaskId: task.id,
          })
        ),
      ])
      await waitForLockWaiters(2)
      await blocker.commit()
      responses = await sent
    } finally {
      if (!blocker.isCompleted) await blocker.rollback()
    }

    assert.deepEqual(
      responses.map((response) => response.status() < 500),
      [true, true]
    )
    assert.isNull(await RecurringTask.find(task.id))
    assert.deepEqual(await linksOf(vivarium), ['pruning none'])
  })
})
