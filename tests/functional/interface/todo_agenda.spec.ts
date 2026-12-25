import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import type { ApiClient } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { vivariumWithLog } from '#tests/helpers/log'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { countQueries, setSchedule } from '#tests/helpers/schedule'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  daysOf,
  dueOf,
  itemLabel,
  pageText,
  storeLinked,
  storePlanned,
  storeTask,
  tasksOf,
  todoProps,
  todoUrl,
  type DayProps,
  type ItemProps,
} from '#tests/helpers/routine'

/**
 * The agenda of a vivarium, its "Routine" tab and the global agenda
 * (docs/features/19-interface-redesign.md, "À faire", "Agenda global").
 */

/**
 * Wednesday 9 December 2026, at noon in UTC: the next 7 days end on
 * Wednesday 16.
 */
const NOW = '2026-12-09T12:00:00Z'

function before(days: number) {
  return DateTime.fromISO(NOW, { zone: 'utc' })
    .minus({ days })
    .toISO({ suppressMilliseconds: true })!
}

function weekOf(props: Record<string, unknown>) {
  return daysOf(props, ['agendaWeek'])
}

function laterOf(props: Record<string, unknown>) {
  return daysOf(props, ['agendaLater'])
}

function undatedOf(props: Record<string, unknown>) {
  return (props.agendaUndated as ItemProps[]).map(itemLabel)
}

async function globalProps(client: ApiClient, user: User) {
  const response = await client.get('/agenda').withInertia().loginAs(user)
  response.assertStatus(200)
  return response.inertiaProps
}

/**
 * The lines of tasks and planned entries of the page rendered by the
 * server (SSR), with what each offers: "<kind> [done] [menu]".
 */
function gesturesOf(html: string) {
  return [...html.matchAll(/<li[^>]*data-line="(\w+)"[^>]*>([\s\S]*?)<\/li>/g)].map(
    ([, kind, line]) =>
      [kind, line.includes('data-done') ? 'done' : '', line.includes('Actions of') ? 'menu' : '']
        .filter(Boolean)
        .join(' ')
  )
}

/**
 * The groups of lines of the page rendered by the server (SSR), each with
 * its label or its date, then the titles of its lines.
 */
function groupsOf(html: string) {
  return html
    .split(/(?=<div[^>]*data-group=")/)
    .slice(1)
    .map((part) => [
      part.match(/data-group="([^"]*)"/)![1],
      ...[...part.matchAll(/data-title[^>]*>([^<]*)</g)].map(([, title]) => title.trim()),
    ])
}

test.group('Interface: agenda of a vivarium', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('UIX-20 the agenda has what is due, then the next 7 days, then "Later", then "No date"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const planned = (task: string, dueOn?: string) =>
      storePlanned(vivarium, { category: 'maintenance', task }, dueOn)
    await planned('Someday')
    await planned('Far', '2027-01-20')
    await planned('Near', '2026-12-12')
    await planned('Overdue', '2026-12-05')

    const response = await client.get(todoUrl(vivarium)).loginAs(user)
    const html = renderedPage(response)
    const sections = html.split(/(?=<section[^>]*data-section=)/).slice(1)

    assert.deepEqual(
      sections.map((section) => section.match(/data-section="(\w+)"/)![1]),
      ['due', 'week', 'later', 'undated']
    )
    for (const [index, labels] of [
      ['Overdue'],
      ['Next 7 days', 'Near'],
      ['Later', 'Far'],
      ['No date', 'Someday'],
    ].entries()) {
      for (const label of labels) {
        assert.include(textOf(sections[index]), label)
      }
    }
  })

  test('UIX-20 the planned entries without date are the most recent first, and enough for the agenda not to be empty', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const empty = await todoProps(client, user, vivarium)
    assert.isTrue(empty.agendaEmpty)

    for (const [index, task] of ['Old', 'Recent'].entries()) {
      const entry = await storePlanned(vivarium, { category: 'maintenance', task })
      await entry.merge({ createdAt: DateTime.fromISO(before(2 - index)) }).save()
    }

    const props = await todoProps(client, user, vivarium)
    assert.isFalse(props.agendaEmpty)
    assert.deepEqual(undatedOf(props), ['planned Recent', 'planned Old'])
    assert.deepEqual(undatedOf(await globalProps(client, user)), ['planned Recent', 'planned Old'])
  })

  test('UIX-21 a daily task done today has a line each of the next 7 days, only the first one real, and one line in "Later"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    await storeLinked(vivarium, task, '2026-12-09T09:00:00Z')

    const props = await todoProps(client, user, vivarium)

    assert.deepEqual(dueOf(props), [])
    assert.deepEqual(weekOf(props), [
      '2026-12-10: recurring Top-off upcoming:1',
      '2026-12-11: projection Top-off',
      '2026-12-12: projection Top-off',
      '2026-12-13: projection Top-off',
      '2026-12-14: projection Top-off',
      '2026-12-15: projection Top-off',
      '2026-12-16: projection Top-off',
    ])
    assert.deepEqual(laterOf(props), ['2026-12-17: projection Top-off'])
    assert.deepEqual(
      (props.agendaWeek as DayProps[]).map(({ offset }) => offset),
      [1, 2, 3, 4, 5, 6, 7]
    )
  })

  test('UIX-22 an overdue weekly task is due, with a projection in the week and one in "Later"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-11-01' }
    )
    await storeLinked(vivarium, task, '2026-11-29T10:00:00Z')

    const props = await todoProps(client, user, vivarium)

    assert.deepEqual(dueOf(props), ['recurring Pruning overdue:3'])
    assert.deepEqual(weekOf(props), ['2026-12-13: projection Pruning'])
    assert.deepEqual(laterOf(props), ['2026-12-20: projection Pruning'])
  })

  test('UIX-22 a task of the 1st of the month done on December 23 has only one line, on February 1', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Filter' },
      { frequency: 'month', monthDay: 1, startsOn: '2026-11-01' }
    )
    await storeLinked(vivarium, task, '2026-12-23T10:00:00Z')
    freezeNow('2026-12-23T12:00:00Z')

    const props = await todoProps(client, user, vivarium)

    assert.deepEqual(dueOf(props), [])
    assert.deepEqual(weekOf(props), [])
    assert.deepEqual(laterOf(props), ['2027-02-01: recurring Filter upcoming:40'])
  })

  test('UIX-23 a task that ends in the week has no line in "Later"', async ({ client, assert }) => {
    const { user, vivarium } = await vivariumWithLog()
    for (const [task, endsOn] of [
      ['Ends in the week', '2026-12-16'],
      ['Ends after', '2026-12-17'],
    ]) {
      await storeTask(
        vivarium,
        { category: 'maintenance', task },
        { frequency: 'day', interval: 4, startsOn: '2026-12-09', endsOn }
      )
    }

    const props = await todoProps(client, user, vivarium)

    assert.deepEqual(weekOf(props), [
      '2026-12-13: projection Ends after | projection Ends in the week',
    ])
    assert.deepEqual(laterOf(props), ['2026-12-17: projection Ends after'])
  })

  test('UIX-24 a planned entry is in the week up to 7 days ahead, then in "Later" however far, or in "No date"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const planned = (task: string, dueOn?: string) =>
      storePlanned(vivarium, { category: 'maintenance', task }, dueOn)
    await planned('In 7 days', '2026-12-16')
    await planned('In 8 days', '2026-12-17')
    await planned('In 18 months', '2028-06-09')
    await planned('Someday')

    const props = await todoProps(client, user, vivarium)

    assert.deepEqual(weekOf(props), ['2026-12-16: planned In 7 days upcoming:7'])
    assert.deepEqual(laterOf(props), [
      '2026-12-17: planned In 8 days upcoming:8',
      '2028-06-09: planned In 18 months upcoming:548',
    ])
    assert.deepEqual(undatedOf(props), ['planned Someday'])
    assert.include(pageText(await client.get(todoUrl(vivarium)).loginAs(user)), 'June 9, 2028')
  })

  test('UIX-24 the 7 days are those of the time zone of the user', async ({ client, assert }) => {
    /**
     * Already Thursday 10 in Auckland: the week ends on Thursday 17.
     */
    const user = await UserFactory.merge({ timezone: 'Pacific/Auckland' }).create()
    const { vivarium } = await vivariumTracking(['ph', 'kh'], user)
    const planned = (task: string, dueOn: string) =>
      storePlanned(vivarium, { category: 'maintenance', task }, dueOn)
    await planned('Today', '2026-12-10')
    await planned('In 7 days', '2026-12-17')
    await planned('In 8 days', '2026-12-18')
    await storeTask(vivarium, { category: 'top_off' }, { frequency: 'day', startsOn: '2026-12-10' })
    /**
     * Due on Thursday 17 in UTC, at 23:30 then at 00:30 the next day in
     * Auckland.
     */
    await storeMeasures(vivarium, '2026-12-03T10:30:00Z', { ph: 7 })
    await storeMeasures(vivarium, '2026-12-03T11:30:00Z', { kh: 6 })

    for (const props of [
      await todoProps(client, user, vivarium),
      await globalProps(client, user),
    ]) {
      assert.deepEqual(dueOf(props), ['planned Today today:0', 'recurring Top-off today:0'])
      const week = weekOf(props)
      assert.lengthOf(week, 7)
      assert.equal(week[0], '2026-12-11: projection Top-off')
      assert.equal(
        week[6],
        '2026-12-17: planned In 7 days upcoming:7 | projection Top-off | measures ph'
      )
      assert.deepEqual(laterOf(props), [
        '2026-12-18: planned In 8 days upcoming:8 | projection Top-off | measures kh',
      ])
    }
  })

  test('UIX-25 a tracked measure is on one line only, that of its due day, in the week or in "Later"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh', 'gh'])
    await storeMeasures(vivarium, before(11), { ph: 7, gh: 8 })
    await storeMeasures(vivarium, before(4), { kh: 6 })
    await setSchedule(vivarium, 'ph', { measureEveryDays: 14 })
    await setSchedule(vivarium, 'gh', { measureEveryDays: 14 })
    await setSchedule(vivarium, 'kh', { measureEveryDays: 14 })

    const props = await todoProps(client, user, vivarium)

    assert.deepEqual(dueOf(props), [])
    assert.deepEqual(weekOf(props), ['2026-12-12: measures ph,gh'])
    assert.deepEqual(laterOf(props), ['2026-12-19: measures kh'])
  })

  test('UIX-26 a task that cannot be done yet has no "Done", a projection has neither "Done" nor menu', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-11-01' }
    )
    await storeLinked(vivarium, task, '2026-12-06T10:00:00Z')

    for (const url of [todoUrl(vivarium), '/agenda']) {
      freezeNow(NOW)
      const wednesday = await client.get(url).loginAs(user)
      assert.deepEqual(gesturesOf(renderedPage(wednesday)), ['recurring menu', 'projection'])

      freezeNow('2026-12-10T12:00:00Z')
      const thursday = await client.get(url).loginAs(user)
      assert.deepEqual(gesturesOf(renderedPage(thursday)), ['recurring done menu', 'projection'])
    }

    const props = await todoProps(client, user, vivarium)
    assert.isTrue((props.agendaWeek as DayProps[])[0].items[0].task!.canComplete)
    const projection = (props.agendaLater as DayProps[])[0].items[0]
    assert.equal(projection.kind, 'projection')
    assert.isFalse(projection.task!.canComplete)
    assert.isNull(projection.task!.mark)
  })

  test('UIX-26 the legend of the projections is there with one in the week only, and each has it as the name of its icon', async ({
    client,
    assert,
  }) => {
    const LEGEND = 'will come back, if the previous one is done'
    const { user, vivarium } = await vivariumWithLog()
    const agenda = async () => renderedPage(await client.get(todoUrl(vivarium)).loginAs(user))

    // Every Saturday: the 12th is real, the 19th, a projection, is "Later"
    await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'week', weekdays: [6], startsOn: '2026-12-09' }
    )
    const without = await agenda()
    assert.notInclude(without, 'data-legend')
    assert.lengthOf(without.match(new RegExp(`role="img"[^>]*aria-label="${LEGEND}"`, 'g'))!, 1)

    await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Pump' },
      { frequency: 'day', interval: 3, startsOn: '2026-12-10' }
    )
    const html = await agenda()
    assert.match(html, /data-legend/)
    assert.include(textOf(html), LEGEND)
  })

  test('UIX-28 a line names its gestures: "Done" and its menu for a task, "Reading" for a parameter', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storePlanned(vivarium, { category: 'maintenance', task: 'Pump' }, '2026-12-09')

    for (const url of [todoUrl(vivarium), '/agenda']) {
      const html = renderedPage(await client.get(url).loginAs(user))
      assert.match(html, /<button[^>]*aria-label="Done: Pump"/)
      assert.match(html, /aria-label="Actions of (&quot;|")Pump/)
      assert.match(html, /<button[^>]*aria-label="Reading: pH"/)
    }
  })

  test('UIX-27 the "Routine" tab has the tasks by next date, the overdue ones first, with their last time, then the ended ones', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const store = (task: string, startsOn: string, endsOn?: string) =>
      storeTask(
        vivarium,
        { category: 'maintenance', task },
        { frequency: 'day', interval: 10, startsOn, endsOn }
      )
    await store('Ended', '2026-11-01', '2026-11-05')
    await store('Beta', '2026-12-15')
    await store('Alpha', '2026-12-15')
    const overdue = await store('Zeta', '2026-11-26')
    await storeLinked(vivarium, overdue, '2026-11-26T10:00:00Z')
    await store('Today', '2026-12-09')

    const tasks = await tasksOf(client, user, vivarium)
    assert.deepEqual(
      tasks.map(
        ({ title, dueOn, mark, ended }) =>
          `${title} ${ended ? 'ended' : `${dueOn} ${mark!.status}:${mark!.days}`}`
      ),
      [
        'Zeta 2026-12-06 overdue:3',
        'Today 2026-12-09 today:0',
        'Alpha 2026-12-15 upcoming:6',
        'Beta 2026-12-15 upcoming:6',
        'Ended ended',
      ]
    )

    const text = pageText(await client.get(todoUrl(vivarium, '?tab=routine')).loginAs(user))
    assert.include(text, 'Last time: Thursday, November 26')
    assert.include(text, 'Last time: never')
    const order = ['Zeta', 'Today', 'Alpha', 'Beta', 'Ended on'].map((label) => text.indexOf(label))
    assert.notInclude(order, -1)
    assert.deepEqual(
      order,
      [...order].sort((one, other) => one - other)
    )
  })

  test('UIX-27 the "Routine" tab groups the tasks by next date, with their menu and without "Done"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    for (const [task, startsOn, endsOn] of [
      ['Ended', '2026-11-01', '2026-11-05'],
      ['Beta', '2026-12-15'],
      ['Alpha', '2026-12-15'],
      ['Zeta', '2026-12-06'],
      ['Today', '2026-12-09'],
    ]) {
      await storeTask(
        vivarium,
        { category: 'maintenance', task },
        { frequency: 'day', interval: 10, startsOn, endsOn }
      )
    }

    const html = renderedPage(await client.get(todoUrl(vivarium, '?tab=routine')).loginAs(user))

    assert.deepEqual(groupsOf(html), [
      ['overdue', 'Zeta'],
      ['2026-12-09', 'Today'],
      ['2026-12-15', 'Alpha', 'Beta'],
      ['none', 'Ended'],
    ])
    assert.deepEqual(gesturesOf(html), Array(5).fill('recurring menu'))
    const text = textOf(html)
    assert.include(text, '3 days overdue')
    assert.include(text, 'Tuesday, December 15')
  })

  test('UIX-27 the "Planned" tab groups the planned entries by date, with "Done"; an archived vivarium keeps the dates, without lateness nor action', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    for (const [task, dueOn] of [
      ['Late', '2026-12-06'],
      ['Soon', '2026-12-12'],
      ['Far', '2028-06-09'],
      ['Someday', undefined],
    ] as const) {
      await storePlanned(vivarium, { category: 'maintenance', task }, dueOn)
    }
    const planned = async () =>
      renderedPage(await client.get(todoUrl(vivarium, '?tab=planned')).loginAs(user))

    const html = await planned()
    assert.deepEqual(groupsOf(html), [
      ['overdue', 'Late'],
      ['2026-12-12', 'Soon'],
      ['2028-06-09', 'Far'],
      ['undated', 'Someday'],
    ])
    assert.deepEqual(gesturesOf(html), Array(4).fill('planned done menu'))
    assert.include(textOf(html), 'June 9, 2028')

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    const archived = await planned()
    assert.deepEqual(groupsOf(archived), [
      ['2026-12-06', 'Late'],
      ['2026-12-12', 'Soon'],
      ['2028-06-09', 'Far'],
      ['undated', 'Someday'],
    ])
    assert.deepEqual(gesturesOf(archived), Array(4).fill('planned'))
    assert.notInclude(archived, 'data-mark')
    assert.include(textOf(archived), 'December 6, 2026')
  })

  test('UIX-27 the "Routine" tab of an archived vivarium has every task by title, without date nor lateness', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    for (const [task, startsOn, endsOn] of [
      ['Beta', '2026-12-01'],
      ['Gamma', '2026-11-20'],
      ['Alpha', '2026-11-01', '2026-11-05'],
      ['Delta', '2026-12-20'],
    ]) {
      await storeTask(
        vivarium,
        { category: 'maintenance', task },
        { frequency: 'day', interval: 10, startsOn, endsOn }
      )
    }
    await vivarium.merge({ archivedAt: DateTime.now() }).save()

    const tasks = await tasksOf(client, user, vivarium)

    assert.deepEqual(
      tasks.map(({ title, dueOn, mark, canComplete }) => ({ title, dueOn, mark, canComplete })),
      ['Alpha', 'Beta', 'Delta', 'Gamma'].map((title) => ({
        title,
        dueOn: null,
        mark: null,
        canComplete: false,
      }))
    )
    const html = renderedPage(await client.get(todoUrl(vivarium, '?tab=routine')).loginAs(user))
    const titles = [...html.matchAll(/data-title[^>]*>([^<]*)</g)].map(([, title]) => title.trim())
    assert.deepEqual(titles, ['Alpha', 'Beta', 'Delta', 'Gamma'])
    assert.deepEqual(gesturesOf(html), Array(4).fill('recurring'))
    assert.notInclude(html, 'data-mark')
    assert.notInclude(html, 'data-day')
  })

  test('UIX-29 the agenda makes the same number of queries with 1 and 10 tasks', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const add = async (count: number) => {
      for (let index = 0; index < count; index++) {
        const task = await storeTask(
          vivarium,
          { category: 'maintenance', task: `Task ${index}` },
          { frequency: 'day', interval: 3, startsOn: '2026-12-01' }
        )
        await storeLinked(vivarium, task, '2026-12-07T10:00:00Z')
        await storePlanned(vivarium, { category: 'pruning' }, '2026-12-20')
        await storePlanned(vivarium, { category: 'pruning' })
      }
    }
    const page = () => todoProps(client, user, vivarium)

    await add(1)
    /**
     * The first request also records the last activity of the user.
     */
    await page()
    const one = await countQueries(page)
    await add(9)
    assert.equal(await countQueries(page), one)
  })
})

test.group('Interface: global agenda', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('UIX-28 the global agenda has the same sections for all the vivariums in service, each line with its vivarium, grouped by vivarium in a day', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const owner = await UserFactory.create()
    const named = async (name: string, by: User) => {
      const { vivarium } = await vivariumWithLog({}, by)
      return vivarium.merge({ name }).save()
    }
    const shared = await named('Alpha', owner)
    await VivariumMember.create({ vivariumId: shared.id, userId: user.id })
    const own = await named('Beta', user)
    const archived = await named('Archived', user)
    for (const vivarium of [own, shared, archived]) {
      await storeTask(
        vivarium,
        { category: 'pruning' },
        { frequency: 'week', weekdays: [6], startsOn: '2026-12-09' }
      )
      await storePlanned(vivarium, { category: 'maintenance', task: 'Pump' }, '2026-12-08')
      await storePlanned(vivarium, { category: 'maintenance', task: 'Zeolite' }, '2026-12-12')
      await storePlanned(vivarium, { category: 'maintenance', task: 'Someday' })
    }
    await archived.merge({ archivedAt: DateTime.now() }).save()

    const props = await globalProps(client, user)
    const lines = (items: ItemProps[]) =>
      items.map((item) => `${item.vivarium.name} ${item.kind} ${(item.task ?? item.entry)!.title}`)
    const days = (section: unknown) =>
      (section as DayProps[]).map(({ date, items }) => [date, ...lines(items)])

    assert.deepEqual(lines(props.agendaDue as ItemProps[]), [
      'Alpha planned Pump',
      'Beta planned Pump',
    ])
    assert.deepEqual(days(props.agendaWeek), [
      [
        '2026-12-12',
        'Alpha planned Zeolite',
        'Alpha recurring Pruning',
        'Beta planned Zeolite',
        'Beta recurring Pruning',
      ],
    ])
    assert.deepEqual(days(props.agendaLater), [
      ['2026-12-19', 'Alpha projection Pruning', 'Beta projection Pruning'],
    ])
    assert.sameMembers(lines(props.agendaUndated as ItemProps[]), [
      'Alpha planned Someday',
      'Beta planned Someday',
    ])

    const html = renderedPage(await client.get('/agenda').loginAs(user))
    const line = /<li[^>]*data-line="\w+"[^>]*>([\s\S]*?)<\/li>/g
    const vivariums = [...html.matchAll(line)].map(([, content]) => textOf(content))
    assert.lengthOf(vivariums, 10)
    for (const text of vivariums) {
      assert.match(text, /Alpha|Beta/)
    }
  })

  test('UIX-28 the global agenda no longer receives the vivariums and their categories to plan in, nor offers to plan', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    await storePlanned(vivarium, { category: 'pruning' }, '2026-12-12')

    const props = await globalProps(client, user)
    assert.notProperty(props, 'vivariums')
    const html = renderedPage(await client.get('/agenda').loginAs(user))
    assert.notMatch(html, /\sdata-plan[\s>=]/)
    assert.notInclude(html, 'data-add')
  })

  test('UIX-29 the global agenda makes the same number of queries with 1 and 10 vivariums', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const add = async (count: number) => {
      for (let index = 0; index < count; index++) {
        const { vivarium } = await vivariumTracking(['ph'], user)
        await storeMeasures(vivarium, before(10), { ph: 7 })
        const task = await storeTask(
          vivarium,
          { category: 'pruning' },
          { frequency: 'day', interval: 2, startsOn: '2026-12-01' }
        )
        await storeLinked(vivarium, task, '2026-12-05T10:00:00Z')
        await storePlanned(vivarium, { category: 'pruning' }, '2026-12-20')
        await storePlanned(vivarium, { category: 'pruning' })
      }
    }
    const page = () => globalProps(client, user)

    await add(1)
    await page()
    const one = await countQueries(page)
    await add(9)
    assert.equal(await countQueries(page), one)
  })
})
