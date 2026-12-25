import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { vivariumWithLog } from '#tests/helpers/log'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { countQueries, renderedTodo, type HomeProps } from '#tests/helpers/schedule'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { storeLinked, storePlanned, storeTask } from '#tests/helpers/routine'

/**
 * The "To do" list and the cards of the home page
 * (docs/features/15-routine.md, "Accueil").
 */

/**
 * Wednesday 9 December 2026, at noon in UTC.
 */
const NOW = '2026-12-09T12:00:00Z'

function before(days: number) {
  return DateTime.fromISO(NOW, { zone: 'utc' })
    .minus({ days })
    .toISO({ suppressMilliseconds: true })!
}

async function named(user: User, name: string) {
  const { vivarium } = await vivariumWithLog({}, user)
  await vivarium.merge({ name }).save()
  return vivarium
}

test.group('Routine: home page', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('RTN-29 a vivarium with an overdue task has a "To do" line to its "To do" page; one with only parameters keeps the dashboard', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const tasks = await named(user, 'A tasks')
    await storeTask(
      tasks,
      { category: 'water_change', volumeLiters: 15 },
      { frequency: 'week', weekdays: [7], startsOn: '2026-12-06' }
    )
    const { vivarium: measures } = await vivariumTracking(['ph'], user)
    await measures.merge({ name: 'B measures' }).save()

    const response = await client.get('/').loginAs(user)

    assert.deepEqual(renderedTodo(response), [
      {
        href: `/vivariums/${tasks.id}/todo`,
        text: 'A tasks 1 overdue · 3 d See',
      },
      {
        href: `/vivariums/${measures.id}?add=reading`,
        text: 'B measures 1 due Reading',
      },
    ])
    assert.include(textOf(renderedPage(response)), 'To do Agenda')
  })

  test('RTN-30 the vivariums with something overdue come first; an upcoming task or an archived vivarium gives no line', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const today = await named(user, 'A today')
    await storePlanned(today, { category: 'pruning' }, '2026-12-09')
    const overdue = await named(user, 'B overdue')
    await storePlanned(overdue, { category: 'pruning' }, '2026-12-08')
    const { vivarium: stale } = await vivariumTracking(['ph'], user)
    await stale.merge({ name: 'C stale' }).save()
    await storeMeasures(stale, before(40), { ph: 7 })
    const upcoming = await named(user, 'D upcoming')
    await storePlanned(upcoming, { category: 'pruning' }, '2026-12-10')
    const archived = await named(user, 'E archived')
    await storePlanned(archived, { category: 'pruning' }, '2026-12-01')
    await archived.merge({ archivedAt: DateTime.now() }).save()

    const response = await client.get('/').loginAs(user)

    assert.deepEqual(
      renderedTodo(response).map(({ text }) => text),
      ['B overdue 1 overdue · 1 d See', 'C stale 1 stale Reading', 'A today 1 today See']
    )
  })

  test('RTN-31 a "To do" line counts what is overdue, with the longest delay, today, stale and to measure, without what is to come; the cards count nothing due', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh', 'gh'])
    await storeMeasures(vivarium, before(40), { ph: 7 })
    await storeMeasures(vivarium, before(20), { kh: 6 })
    await storeMeasures(vivarium, before(25), { gh: 8 })
    await storePlanned(vivarium, { category: 'pruning' }, '2026-12-07')
    await storePlanned(vivarium, { category: 'pruning' }, '2026-12-09')
    await storePlanned(vivarium, { category: 'pruning' }, '2026-12-16')
    await storePlanned(vivarium, { category: 'pruning' }, '2026-12-17')
    const daily = await storeTask(
      vivarium,
      { category: 'top_off' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    await storeLinked(vivarium, daily, '2026-12-08T10:00:00Z')
    await storeTask(
      vivarium,
      { category: 'water_change' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-12-09' }
    )

    const response = await client.get('/').withInertia().loginAs(user)
    const { vivariums, todo } = response.inertiaProps as unknown as HomeProps

    assert.deepInclude(todo[0], {
      overdueCount: 1,
      overdueDays: 2,
      todayCount: 2,
      staleCount: 1,
      dueCount: 1,
    })
    assert.notProperty(vivariums[0], 'dueCounts')
    assert.notProperty(vivariums[0], 'taskCounts')
    const rendered = await client.get('/').loginAs(user)
    assert.equal(
      renderedTodo(rendered)[0].text,
      `${vivarium.name} 1 overdue · 2 d 2 today 1 stale 1 due See`
    )
    assert.lengthOf(textOf(renderedPage(rendered)).match(/\d+ (stale|due|overdue|today)/g)!, 4)
  })

  test('RTN-32 the home page makes the same number of queries with 1 and 10 vivariums, and 1 and 10 tasks and planned entries each', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const fill = async (vivariums: number, items: number) => {
      for (let index = 0; index < vivariums; index++) {
        const { vivarium } = await vivariumTracking(['ph'], user)
        for (let item = 0; item < items; item++) {
          const task = await storeTask(
            vivarium,
            { category: 'pruning' },
            { frequency: 'day', interval: 2, startsOn: '2026-12-01' }
          )
          await storeLinked(vivarium, task, '2026-12-05T10:00:00Z')
          await storePlanned(vivarium, { category: 'pruning' }, '2026-12-08')
        }
      }
    }
    const home = () => client.get('/').withInertia().loginAs(user)

    await fill(1, 1)
    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(home)
    const base = await countQueries(home)
    await fill(9, 1)
    const tenVivariums = await countQueries(home)
    await fill(1, 10)
    const tenItems = await countQueries(home)

    assert.equal(tenVivariums, base)
    assert.equal(tenItems, base)
  })
})
