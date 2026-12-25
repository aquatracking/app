import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import LogEntry from '#models/log_entry'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { renderedPage } from '#tests/helpers/responses'
import { setSchedule } from '#tests/helpers/schedule'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { postEntry, vivariumWithLog } from '#tests/helpers/log'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  blocksInParagraphs,
  daysOf,
  dueOf,
  pageText,
  plannedUrl,
  sendForm,
  storeLinked,
  storePlanned,
  storeTask,
  tasksUrl,
  todoPage,
  todoProps,
  todoUrl,
  type DayProps,
  type ItemProps,
} from '#tests/helpers/routine'

/**
 * The "To do" page of a vivarium: its agenda, its routine and its
 * planned entries (docs/features/15-routine.md, "Page « À faire »").
 */

/**
 * Wednesday 9 December 2026, at noon in UTC.
 */
const NOW = '2026-12-09T12:00:00Z'

const SUNDAYS = { frequency: 'week', weekdays: [7] } as const

function before(days: number) {
  return DateTime.fromISO(NOW, { zone: 'utc' })
    .minus({ days })
    .toISO({ suppressMilliseconds: true })!
}

test.group('Routine: the "To do" page', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('RTN-24 the agenda shows what is due, the most overdue first, then the next 7 days and "Later" under their headings', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await storeMeasures(vivarium, before(40), { ph: 7 })
    await storeMeasures(vivarium, before(20), { kh: 6 })
    await storePlanned(vivarium, { category: 'maintenance', task: 'Overdue three' }, '2026-12-06')
    const task = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Overdue one' },
      { frequency: 'day', interval: 7, startsOn: '2026-12-01' }
    )
    await storeLinked(vivarium, task, '2026-12-01T10:00:00Z')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Today' }, '2026-12-09')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Soon' }, '2026-12-12')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Filter' }, '2026-12-19')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Late' }, '2027-01-02')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Latest' }, '2027-01-10')

    const props = await todoProps(client, user, vivarium)
    assert.deepEqual(dueOf(props), [
      'planned Overdue three overdue:3',
      'recurring Overdue one overdue:1',
      'planned Today today:0',
      'measure ph stale',
      'measure kh due',
    ])
    assert.deepEqual(daysOf(props), [
      '2026-12-12: planned Soon upcoming:3',
      '2026-12-15: projection Overdue one',
      '2026-12-19: planned Filter upcoming:10',
      '2026-12-22: projection Overdue one',
      '2027-01-02: planned Late upcoming:24',
      '2027-01-10: planned Latest upcoming:32',
    ])

    const rendered = await client.get(todoUrl(vivarium)).loginAs(user)
    assert.deepEqual(blocksInParagraphs(rendered), [])
    const text = pageText(rendered)
    const order = [
      'To do',
      'Overdue three',
      'Overdue one',
      'Today',
      'pH',
      'KH',
      'Next 7 days',
      'Saturday, December 12',
      'Soon',
      'Later',
      'Saturday, December 19',
      'Filter',
      'Saturday, January 2',
    ].map((label) => text.indexOf(label))
    assert.notInclude(order, -1)
    assert.deepEqual(
      order,
      [...order].sort((a, b) => a - b)
    )
  })

  test('RTN-25 without anything, the agenda explains the routine; with only upcoming lines, "Nothing to do today" then the days', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    const empty = await client.get(todoUrl(vivarium)).loginAs(user)
    const html = renderedPage(empty)
    assert.include(pageText(empty), 'Nothing planned')
    assert.include(html, 'data-empty-action')

    await storePlanned(vivarium, { category: 'pruning' }, '2026-12-10')
    const upcoming = pageText(await client.get(todoUrl(vivarium)).loginAs(user))
    assert.notInclude(upcoming, 'Nothing planned')
    assert.include(upcoming, 'Nothing to do today')
    assert.include(upcoming, 'Tomorrow · Thursday, December 10')
  })

  test('RTN-25 a tracked measure due only in 2 months keeps the agenda from being empty', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storeMeasures(vivarium, '2026-12-08T10:00:00Z', { ph: 7 })
    await setSchedule(vivarium, 'ph', { measureEveryDays: 60 })

    const response = await client.get(todoUrl(vivarium)).loginAs(user)
    assert.notInclude(pageText(response), 'Nothing planned')
    const props = await todoProps(client, user, vivarium)
    assert.isFalse(props.agendaEmpty)
  })

  test('RTN-26 an archived vivarium shows its routine without due date nor action, and refuses every change', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { ...SUNDAYS, startsOn: '2026-12-01' }
    )
    const planned = await storePlanned(vivarium, { category: 'pruning' }, '2026-12-08')
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()

    const agenda = await client.get(todoUrl(vivarium)).loginAs(user)
    assert.include(pageText(agenda), 'Archived tank: no due date')
    assert.notInclude(renderedPage(agenda), 'data-add')
    const props = await todoProps(client, user, vivarium)
    assert.deepEqual(props.agendaDue, [])
    assert.deepEqual(daysOf(props), [])
    assert.deepEqual(props.agendaUndated, [])
    for (const tab of ['routine', 'planned']) {
      const page = await client.get(todoUrl(vivarium, `?tab=${tab}`)).loginAs(user)
      const html = renderedPage(page)
      assert.include(pageText(page), 'Pruning')
      assert.notInclude(html, 'data-done')
      assert.notInclude(html, 'data-mark')
      assert.notInclude(html, 'Actions of')
    }

    const form = { category: 'pruning', frequency: 'week', interval: 1, weekdays: [7] }
    for (const response of [
      await sendForm(client, user, 'post', tasksUrl(vivarium), { ...form, startsOn: '2026-12-09' }),
      await sendForm(client, user, 'put', tasksUrl(vivarium, task), {
        ...form,
        startsOn: '2026-12-01',
        comment: 'Changed',
      }),
      await sendForm(client, user, 'delete', tasksUrl(vivarium, task)),
      await sendForm(client, user, 'post', plannedUrl(vivarium), { category: 'pruning' }),
      await sendForm(client, user, 'put', plannedUrl(vivarium, planned), {
        category: 'pruning',
        comment: 'Changed',
      }),
      await sendForm(client, user, 'delete', plannedUrl(vivarium, planned)),
      await postEntry(
        client,
        user,
        vivarium,
        { category: 'pruning', occurredAt: '2026-12-09T09:00', recurringTaskId: task.id },
        { from: 'todo' }
      ),
      await postEntry(
        client,
        user,
        vivarium,
        { category: 'pruning', occurredAt: '2026-12-09T09:00', plannedEntryId: planned.id },
        { from: 'todo' }
      ),
    ]) {
      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'This tank is archived: unarchive it to change it.',
      })
    }
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 1)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 1)
    assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 0)
    await task.refresh()
    assert.isNull(task.comment)
    await planned.refresh()
    assert.isNull(planned.comment)
  })

  test('RTN-40 a task done shows on its due date, with "Done" once a linked entry would count, then its projection', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'water_change', volumeLiters: 15 },
      { ...SUNDAYS, startsOn: '2026-11-01' }
    )
    await storeLinked(vivarium, task, '2026-12-06T10:00:00Z')
    const lineOf = (props: Record<string, unknown>, date: string) =>
      (props.agendaWeek as DayProps[]).find((day) => day.date === date)?.items[0]

    let props = await todoProps(client, user, vivarium)
    assert.deepEqual(daysOf(props), [
      '2026-12-13: recurring Water change · 15 L upcoming:4',
      '2026-12-20: projection Water change · 15 L',
    ])
    assert.isFalse(lineOf(props, '2026-12-13')!.task!.canComplete)

    freezeNow('2026-12-10T12:00:00Z')
    props = await todoProps(client, user, vivarium)
    assert.isTrue(lineOf(props, '2026-12-13')!.task!.canComplete)

    await storeLinked(vivarium, task, '2026-11-29T10:00:00Z')
    await LogEntry.query()
      .where('recurring_task_id', task.id)
      .where('occurred_at', '>', '2026-12-01')
      .delete()
    props = await todoProps(client, user, vivarium)
    assert.deepEqual(dueOf(props), ['recurring Water change · 15 L overdue:4'])
    assert.deepEqual(daysOf(props), [
      '2026-12-13: projection Water change · 15 L',
      '2026-12-20: projection Water change · 15 L',
    ])
  })

  test('RTN-43 a tracked measure without level is on the "To measure" line of its due day, in "To do" when due later today, then once due', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storeMeasures(vivarium, before(10), { ph: 7 })

    const upcoming = await todoProps(client, user, vivarium)
    assert.deepEqual(dueOf(upcoming), [])
    assert.deepEqual(daysOf(upcoming), ['2026-12-13: measures ph'])

    await storeMeasures(vivarium, before(20), { ph: 7 })
    const { default: Measure } = await import('#models/measure')
    await Measure.query()
      .where('vivarium_id', vivarium.id)
      .where('measured_at', '>', before(15))
      .delete()
    const due = await todoPage(client, user, vivarium)
    assert.deepEqual(dueOf(due.inertiaProps), ['measure ph due'])
    assert.deepEqual(daysOf(due.inertiaProps), [])
    assert.equal((due.inertiaProps.agendaDue as ItemProps[])[0].measure!.staleInDays, 10)
    assert.include(pageText(await client.get(todoUrl(vivarium)).loginAs(user)), 'Stale in 10 days')

    const paris = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const later = await vivariumTracking(['ph', 'kh'], paris)
    await storeMeasures(later.vivarium, '2026-11-25T19:00:00Z', { ph: 7 })
    await storeMeasures(later.vivarium, before(20), { kh: 6 })
    const today = await todoPage(client, paris, later.vivarium)
    assert.deepEqual(dueOf(today.inertiaProps), ['measure kh due', 'measure ph null'])
    assert.equal(
      (today.inertiaProps.agendaDue as ItemProps[])[1].measure!.dueAt,
      '2026-12-09T19:00:00Z'
    )
    assert.deepEqual(daysOf(today.inertiaProps), [])
    assert.include(
      pageText(await client.get(todoUrl(later.vivarium)).loginAs(paris)),
      'To measure from 8:00 PM'
    )
  })

  test('RTN-44 the "Routine" tab lists the tasks with their last time, the "Planned" tab the dated ones by date then the others; an unknown tab shows the agenda', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const done = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Filter' },
      { ...SUNDAYS, startsOn: '2026-11-01' }
    )
    await storeLinked(vivarium, done, '2026-11-07T10:00:00Z')
    await storeTask(vivarium, { category: 'pruning' }, { ...SUNDAYS, startsOn: '2026-12-09' })
    await storePlanned(vivarium, { category: 'maintenance', task: 'Undated old' })
    await storePlanned(vivarium, { category: 'maintenance', task: 'Later' }, '2026-12-20')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Sooner' }, '2026-12-10')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Undated new' })

    const routine = pageText(await client.get(todoUrl(vivarium, '?tab=routine')).loginAs(user))
    assert.include(routine, 'Last time: Saturday, November 7')
    assert.include(routine, 'Last time: never')

    const planned = await todoPage(client, user, vivarium, '?tab=planned')
    assert.deepEqual(
      (planned.inertiaProps.plannedEntries as { title: string }[]).map(({ title }) => title),
      ['Sooner', 'Later', 'Undated new', 'Undated old']
    )
    const text = pageText(await client.get(todoUrl(vivarium, '?tab=planned')).loginAs(user))
    const order = [
      'Tomorrow · Thursday, December 10',
      'Sooner',
      'Sunday, December 20',
      'Later',
      'No date',
      'Undated new',
      'Undated old',
    ].map((label) => text.indexOf(label))
    assert.notInclude(order, -1)
    assert.deepEqual(
      order,
      [...order].sort((one, other) => one - other)
    )

    const unknown = await todoPage(client, user, vivarium, '?tab=log')
    assert.equal(unknown.inertiaProps.tab, 'agenda')
  })
})
