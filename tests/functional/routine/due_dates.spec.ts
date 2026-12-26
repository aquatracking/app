import { test } from '@japa/runner'
import LogEntry from '#models/log_entry'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { deleteEntry, putEntry, vivariumWithLog } from '#tests/helpers/log'
import {
  daysOf,
  dueOf,
  pageText,
  sendForm,
  stateOf,
  storeLinked,
  storePlanned,
  storeTask,
  tasksOf,
  tasksUrl,
  todoPage,
  todoUrl,
} from '#tests/helpers/routine'

/**
 * The due date and the mark of a recurring task or a planned entry,
 * computed at each reading, for the viewer (docs/features/15-routine.md,
 * "Échéance", "Marque").
 */

const FIRST_SATURDAY = { frequency: 'month', monthWeek: 1, weekdays: [6] } as const

test.group('Routine: due dates and marks', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => unfreezeNow())

  test('RTN-7 without linked entry, the due date is the first date from the start', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    freezeNow('2026-12-13T12:00:00Z')
    const sunday = await storeTask(
      vivarium,
      { category: 'water_change' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-12-13' }
    )
    assert.equal(await stateOf(client, user, vivarium, sunday.id), '2026-12-13 today:0 done')

    freezeNow('2026-12-14T12:00:00Z')
    const monday = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-12-14' }
    )
    assert.equal(await stateOf(client, user, vivarium, monday.id), '2026-12-20 upcoming:6')
  })

  test('RTN-8 the date of the recurrence nearest to the last linked entry is done, and a missed one stays due on one line', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Pump' },
      { ...FIRST_SATURDAY, startsOn: '2027-01-01' }
    )

    freezeNow('2027-03-08T12:00:00Z')
    const friday = await storeLinked(vivarium, task, '2027-03-05T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, task.id), /^2027-04-03 upcoming:26/)
    await friday.delete()
    await storeLinked(vivarium, task, '2027-03-08T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, task.id), /^2027-04-03 upcoming:26/)

    await LogEntry.query().where('recurring_task_id', task.id).delete()
    await storeLinked(vivarium, task, '2027-02-06T10:00:00Z')
    freezeNow('2027-04-10T12:00:00Z')
    assert.equal(await stateOf(client, user, vivarium, task.id), '2027-03-06 overdue:35 done')
    const response = await todoPage(client, user, vivarium)
    assert.deepEqual(dueOf(response.inertiaProps), ['recurring Pump overdue:35'])
  })

  test('RTN-9 a linked entry counts for the nearest date, the older one on a tie', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    freezeNow('2026-12-10T20:00:00Z')
    const sundays = await storeTask(
      vivarium,
      { category: 'water_change' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-11-01' }
    )

    const thursday = await storeLinked(vivarium, sundays, '2026-12-10T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, sundays.id), /^2026-12-20 /)
    await thursday.delete()
    await storeLinked(vivarium, sundays, '2026-12-09T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, sundays.id), /^2026-12-13 /)

    const everyOtherDay = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'day', interval: 2, startsOn: '2026-12-01' }
    )
    await storeLinked(vivarium, everyOtherDay, '2026-12-04T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, everyOtherDay.id), /^2026-12-05 /)
  })

  test('RTN-63 an entry before the first date counts for it only when nearer to it than to the date before the start', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    freezeNow('2026-12-22T20:00:00Z')
    const twiceAWeek = await storeTask(
      vivarium,
      { category: 'water_change' },
      { frequency: 'week', weekdays: [3, 6], startsOn: '2026-12-20' }
    )
    await storeLinked(vivarium, twiceAWeek, '2026-12-20T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, twiceAWeek.id), /^2026-12-23 /)
    await storeLinked(vivarium, twiceAWeek, '2026-12-21T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, twiceAWeek.id), /^2026-12-23 /)
    await storeLinked(vivarium, twiceAWeek, '2026-12-22T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, twiceAWeek.id), /^2026-12-26 /)

    const everyOtherWeek = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'week', interval: 2, weekdays: [6], startsOn: '2026-12-16' }
    )
    await storeLinked(vivarium, everyOtherWeek, '2026-12-16T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, everyOtherWeek.id), /^2027-01-02 /)

    const monthly = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'month', monthDay: 15, startsOn: '2026-12-20' }
    )
    await storeLinked(vivarium, monthly, '2026-12-20T10:00:00Z')
    assert.match(await stateOf(client, user, vivarium, monthly.id), /^2027-01-15 /)
  })

  test('RTN-10 a missing day of the month falls on the last day, and the dates align on the start', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    freezeNow('2027-02-01T12:00:00Z')
    await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Filter' },
      { frequency: 'month', monthDay: 31, startsOn: '2027-02-01' }
    )
    freezeNow('2027-02-21T12:00:00Z')
    const february = await todoPage(client, user, vivarium)
    assert.deepEqual(daysOf(february.inertiaProps), [
      '2027-02-28: recurring Filter upcoming:7',
      '2027-03-31: projection Filter',
    ])
    freezeNow('2027-03-31T12:00:00Z')
    const march = await todoPage(client, user, vivarium)
    assert.deepEqual(daysOf(march.inertiaProps), ['2027-04-30: projection Filter'])

    freezeNow('2026-12-16T12:00:00Z')
    const { user: other, vivarium: second } = await vivariumWithLog()
    await storeTask(
      second,
      { category: 'pruning' },
      { frequency: 'week', interval: 2, weekdays: [6], startsOn: '2026-12-16' }
    )
    const fromWednesday = await todoPage(client, other, second)
    assert.deepEqual(daysOf(fromWednesday.inertiaProps), [
      '2026-12-19: recurring Pruning upcoming:3',
      '2027-01-02: projection Pruning',
    ])

    freezeNow('2026-12-20T12:00:00Z')
    const { user: third, vivarium: thirdVivarium } = await vivariumWithLog()
    const fromSunday = await storeTask(
      thirdVivarium,
      { category: 'pruning' },
      { frequency: 'week', interval: 2, weekdays: [6], startsOn: '2026-12-20' }
    )
    assert.match(await stateOf(client, third, thirdVivarium, fromSunday.id), /^2027-01-02 /)
  })

  test('RTN-51 a task whose end is past is ended: no mark, no line in "To do", no projection, under "Ended"', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumWithLog({}, user)
    freezeNow('2026-12-09T12:00:00Z')
    const task = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'day', startsOn: '2026-12-10', endsOn: '2026-12-14' }
    )
    for (const day of [10, 11, 12, 13]) {
      await storeLinked(vivarium, task, `2026-12-${day}T10:00:00Z`)
    }

    freezeNow('2026-12-14T12:00:00Z')
    assert.equal(await stateOf(client, user, vivarium, task.id), '2026-12-14 today:0 done')

    freezeNow('2026-12-15T12:00:00Z')
    assert.equal(await stateOf(client, user, vivarium, task.id), 'ended 2026-12-14')
    const agenda = await todoPage(client, user, vivarium)
    assert.deepEqual(dueOf(agenda.inertiaProps), [])
    assert.deepEqual(daysOf(agenda.inertiaProps), [])
    const [ended] = await tasksOf(client, user, vivarium)
    assert.isNull(ended.mark)
    assert.isFalse(ended.canComplete)

    const routine = await client.get(todoUrl(vivarium, '?tab=routine')).loginAs(user)
    const text = pageText(routine)
    assert.include(text, 'Terminées')
    assert.include(text, 'Terminée le lundi 14 décembre')
  })

  test('RTN-52 a task whose only remaining date falls after its end has ended; moving its end gives it a due date again', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    freezeNow('2026-11-01T12:00:00Z')
    const task = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Pump' },
      { frequency: 'month', monthDay: 1, startsOn: '2026-11-01', endsOn: '2026-12-20' }
    )
    await storeLinked(vivarium, task, '2026-12-01T10:00:00Z')

    freezeNow('2026-12-09T12:00:00Z')
    assert.equal(await stateOf(client, user, vivarium, task.id), 'ended 2026-12-01')

    const response = await sendForm(client, user, 'put', tasksUrl(vivarium, task), {
      category: 'maintenance',
      task: 'Pump',
      frequency: 'month',
      interval: 1,
      monthDay: 1,
      startsOn: '2026-11-01',
      endsOn: '2027-01-15',
    })
    response.assertStatus(303)
    assert.equal(await stateOf(client, user, vivarium, task.id), '2027-01-01 upcoming:23')
  })

  test('RTN-58 a task whose dates all fall after 9999 has no due date, and its pages answer', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    freezeNow('2026-12-09T12:00:00Z')
    await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'month', monthDay: 1, startsOn: '9999-12-31' }
    )

    const response = await todoPage(client, user, vivarium)

    assert.deepEqual(dueOf(response.inertiaProps), [])
    assert.deepEqual(daysOf(response.inertiaProps), [])
    const [task] = await tasksOf(client, user, vivarium)
    assert.isNull(task.mark)
    assert.isFalse(task.canComplete)
  })

  test('RTN-53 the agenda projects no date after the end of a task', async ({ client, assert }) => {
    const { user, vivarium } = await vivariumWithLog()
    freezeNow('2026-12-09T12:00:00Z')
    await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'day', startsOn: '2026-12-09', endsOn: '2026-12-12' }
    )

    const response = await todoPage(client, user, vivarium)

    assert.deepEqual(daysOf(response.inertiaProps), [
      '2026-12-10: projection Top-off',
      '2026-12-11: projection Top-off',
      '2026-12-12: projection Top-off',
    ])
  })

  test('RTN-54 a task already done keeps no date of its former recurrence once edited from today', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    freezeNow('2026-11-01T12:00:00Z')
    const task = await storeTask(
      vivarium,
      { category: 'water_change' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-11-01' }
    )
    await storeLinked(vivarium, task, '2026-11-29T10:00:00Z')

    freezeNow('2026-12-09T12:00:00Z')
    const response = await sendForm(client, user, 'put', tasksUrl(vivarium, task), {
      category: 'water_change',
      frequency: 'week',
      interval: 1,
      weekdays: [6],
      startsOn: '2026-12-09',
    })
    response.assertStatus(303)

    assert.equal(await stateOf(client, user, vivarium, task.id), '2026-12-12 upcoming:3 done')
  })

  test('RTN-55 "Done" is offered once a linked entry of today would count for the due date', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    freezeNow('2026-11-01T12:00:00Z')
    const task = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Pump' },
      { ...FIRST_SATURDAY, startsOn: '2026-11-01' }
    )
    await storeLinked(vivarium, task, '2026-12-05T10:00:00Z')

    freezeNow('2026-12-19T12:00:00Z')
    assert.equal(await stateOf(client, user, vivarium, task.id), '2027-01-02 upcoming:14')
    freezeNow('2026-12-20T12:00:00Z')
    assert.equal(await stateOf(client, user, vivarium, task.id), '2027-01-02 upcoming:13 done')

    const later = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'day', startsOn: '2026-12-22' }
    )
    freezeNow('2026-12-21T12:00:00Z')
    assert.equal(await stateOf(client, user, vivarium, later.id), '2026-12-22 upcoming:1')
    freezeNow('2026-12-22T12:00:00Z')
    assert.equal(await stateOf(client, user, vivarium, later.id), '2026-12-22 today:0 done')
  })

  test('RTN-12 deleting the last linked entry, moving its date or removing its link gives the due date of the previous one, or of the start', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    freezeNow('2026-12-09T12:00:00Z')
    const task = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const first = await storeLinked(vivarium, task, '2026-12-03T10:00:00Z', user)
    const last = await storeLinked(vivarium, task, '2026-12-07T10:00:00Z', user)
    assert.match(await stateOf(client, user, vivarium, task.id), /^2026-12-08 /)

    const moved = await putEntry(client, user, vivarium, last.id, {
      category: 'top_off',
      occurredAt: '2026-12-02T10:00',
      recurringTaskId: task.id,
    })
    moved.assertStatus(303)
    assert.match(await stateOf(client, user, vivarium, task.id), /^2026-12-04 /)

    const unlinked = await putEntry(client, user, vivarium, first.id, {
      category: 'top_off',
      occurredAt: '2026-12-03T10:00',
    })
    unlinked.assertStatus(303)
    assert.match(await stateOf(client, user, vivarium, task.id), /^2026-12-03 /)

    const deleted = await deleteEntry(client, user, vivarium, last.id)
    deleted.assertStatus(303)
    assert.match(await stateOf(client, user, vivarium, task.id), /^2026-12-01 /)
  })

  test('RTN-13 the last linked entry is dated in the time zone of the viewer', async ({
    client,
    assert,
  }) => {
    const paris = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const toronto = await UserFactory.merge({ timezone: 'America/Toronto' }).create()
    const { vivarium } = await vivariumWithLog({}, paris)
    const { default: VivariumMember } = await import('#models/vivarium_member')
    await VivariumMember.create({ vivariumId: vivarium.id, userId: toronto.id })
    freezeNow('2027-03-07T15:00:00Z')
    const task = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'day', startsOn: '2027-03-01' }
    )
    await storeLinked(vivarium, task, '2027-03-06T23:30:00Z')

    assert.match(await stateOf(client, paris, vivarium, task.id), /^2027-03-08 /)
    assert.match(await stateOf(client, toronto, vivarium, task.id), /^2027-03-07 /)
  })

  test('RTN-14 a planned entry is overdue, today or upcoming by its date, without mark without date', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumWithLog({}, user)
    freezeNow('2026-12-09T12:00:00Z')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Yesterday' }, '2026-12-08')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Today' }, '2026-12-09')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Tomorrow' }, '2026-12-10')
    await storePlanned(vivarium, { category: 'maintenance', task: 'Someday' })

    const response = await todoPage(client, user, vivarium, '?tab=planned')
    assert.deepEqual(
      (
        response.inertiaProps.plannedEntries as {
          title: string
          dueOn: string | null
          mark: { status: string; days: number } | null
        }[]
      ).map(({ title, dueOn, mark }) => [title, dueOn, mark]),
      [
        ['Yesterday', '2026-12-08', { status: 'overdue', days: 1 }],
        ['Today', '2026-12-09', { status: 'today', days: 0 }],
        ['Tomorrow', '2026-12-10', { status: 'upcoming', days: 1 }],
        ['Someday', null, null],
      ]
    )
    const text = pageText(await client.get(todoUrl(vivarium, '?tab=planned')).loginAs(user))
    assert.include(text, "En retard d'un jour")
    assert.include(text, "Aujourd'hui")
    assert.include(text, 'Demain')
    assert.include(text, 'Sans date')
  })
})
