import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import RecurringTask from '#models/recurring_task'
import VivariumMember from '#models/vivarium_member'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { fieldErrors, renderedPage, textOf } from '#tests/helpers/responses'
import { countQueries } from '#tests/helpers/schedule'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { postEntry, terrarium, vivariumWithLog } from '#tests/helpers/log'
import { postReading, storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  blocksInParagraphs,
  agendaSlice,
  pageText,
  sendForm,
  storeLinked,
  storePlanned,
  storeTask,
  tasksUrl,
  type ItemProps,
  todoUrl,
} from '#tests/helpers/routine'

/**
 * The global agenda and the global group of the sidebar
 * (docs/features/15-routine.md, "Agenda global").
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

/**
 * The days of the global agenda, each line with its vivarium:
 * "<date>: <vivarium> <line> | …".
 */
function globalDays(props: Record<string, unknown>) {
  return (props.agendaDays as { date: string; items: ItemProps[] }[]).map(
    ({ date, items }) =>
      `${date}: ${items
        .map((item) => {
          const template = item.task ?? item.entry
          const label = template
            ? `${item.kind} ${template.title}`
            : `${item.kind} ${item.codes!.join(',')}`
          return `${item.vivarium.name} ${label}`
        })
        .join(' | ')}`
  )
}

async function agendaProps(client: Parameters<typeof agendaSlice>[0], user: User) {
  const response = await client.get('/agenda').withInertia().loginAs(user)
  response.assertStatus(200)
  return response.inertiaProps
}

test.group('Routine: global agenda', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('RTN-46 the global agenda is empty only without anything to do or coming up, even beyond its first 4 weeks', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    const empty = await client.get('/agenda').loginAs(user)
    assert.include(pageText(empty), 'Nothing to do or coming up')
    const emptyProps = await agendaProps(client, user)
    assert.isTrue(emptyProps.agendaEmpty)

    await storePlanned(vivarium, { category: 'pruning' }, '2027-02-15')
    const later = await client.get('/agenda').loginAs(user)
    assert.notInclude(pageText(later), 'Nothing to do or coming up')
    const laterProps = await agendaProps(client, user)
    assert.isFalse(laterProps.agendaEmpty)
  })

  test('RTN-46 the global agenda has the lines of the vivariums in service of the user, shared ones included, each with its vivarium', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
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
    const foreign = await named(owner, 'Foreign')
    await storePlanned(foreign, { category: 'pruning' }, '2026-12-08')
    const { vivarium: measured } = await vivariumTracking(['ph'], user)
    await measured.merge({ name: 'Measured' }).save()
    await storeMeasures(measured, before(10), { ph: 7 })

    const props = await agendaProps(client, user)

    assert.deepEqual(
      (props.agendaDue as ItemProps[]).map((item) => `${item.vivarium.name} ${item.kind}`),
      ['Own planned']
    )
    assert.deepEqual(globalDays(props).slice(0, 4), [
      '2026-12-10: Shared planned Pump',
      '2026-12-13: Measured measures ph | Own recurring Filter',
      '2026-12-20: Own projection Filter',
      '2026-12-27: Own projection Filter',
    ])
    const text = pageText(await client.get('/agenda').loginAs(user))
    assert.include(text, 'Shared')
    assert.notInclude(text, 'Archived')
    assert.notInclude(text, 'Foreign')
  })

  test('RTN-47 in a day, the lines are grouped by vivarium, by name, and the parameters of a vivarium are on one line', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    for (const name of ['Beta', 'Alpha']) {
      const { vivarium } = await vivariumTracking(['ph', 'kh'], user)
      await vivarium.merge({ name }).save()
      await storeMeasures(vivarium, before(10), { ph: 7, kh: 6 })
      await storePlanned(vivarium, { category: 'maintenance', task: 'Zeta' }, '2026-12-13')
      await storePlanned(vivarium, { category: 'maintenance', task: 'Eta' }, '2026-12-13')
    }

    const props = await agendaProps(client, user)

    assert.deepEqual(globalDays(props), [
      '2026-12-13: Alpha planned Eta | Alpha planned Zeta | Alpha measures ph,kh | Beta planned Eta | Beta planned Zeta | Beta measures ph,kh',
    ])
    const rendered = await client.get('/agenda').loginAs(user)
    assert.deepEqual(blocksInParagraphs(rendered), [])
    assert.include(pageText(rendered), 'To measure Alpha pH, KH')
  })

  test('RTN-48 planning from the global agenda follows the vivarium chosen, and completing or a reading comes back to it', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { vivarium: foreign } = await vivariumWithLog()
    const { vivarium: dry } = await terrarium(user)
    const { vivarium } = await vivariumWithLog({}, user)
    const task = {
      category: 'water_change',
      frequency: 'week',
      interval: 1,
      weekdays: [7],
      startsOn: '2026-12-09',
    }

    const notFound = await sendForm(
      client,
      user,
      'post',
      `${tasksUrl(foreign)}?from=agenda`,
      task,
      '/agenda'
    )
    notFound.assertStatus(404)
    const refused = await sendForm(
      client,
      user,
      'post',
      `${tasksUrl(dry)}?from=agenda`,
      task,
      '/agenda'
    )
    assert.isNotEmpty(fieldErrors(refused, 'category'))
    assert.lengthOf(await RecurringTask.all(), 0)

    const created = await sendForm(
      client,
      user,
      'post',
      `${tasksUrl(vivarium)}?from=agenda`,
      task,
      '/agenda'
    )
    created.assertHeader('location', '/agenda')
    const stored = await RecurringTask.findByOrFail('vivarium_id', vivarium.id)

    const done = await postEntry(
      client,
      user,
      vivarium,
      {
        category: 'water_change',
        occurredAt: '2026-12-09T09:00',
        volumeLiters: '15',
        recurringTaskId: stored.id,
      },
      { from: 'agenda' }
    )
    done.assertHeader('location', '/agenda')

    const { vivarium: tracked } = await vivariumTracking(['ph'], user)
    const reading = { measuredAt: '2026-12-09T09:00', values: { ph: '7' } }
    const fromAgenda = await postReading(client, user, tracked, reading, { from: 'agenda' })
    fromAgenda.assertHeader('location', '/agenda')
    const fromTodo = await postReading(
      client,
      user,
      tracked,
      { ...reading, measuredAt: '2026-12-09T10:00' },
      { from: 'todo' }
    )
    fromTodo.assertHeader('location', todoUrl(tracked))
    const fromDashboard = await postReading(client, user, tracked, {
      ...reading,
      measuredAt: '2026-12-09T11:00',
    })
    fromDashboard.assertHeader('location', `/vivariums/${tracked.id}`)
  })

  test('RTN-49 the global agenda and a slice of it make the same number of queries with 1 and 10 vivariums', async ({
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
      }
    }
    const page = () => client.get('/agenda').withInertia().loginAs(user)
    const slice = () => agendaSlice(client, user, { url: '/agenda', component: 'agenda/index' }, 1)

    await add(1)
    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(page)
    const pageWithOne = await countQueries(page)
    const sliceWithOne = await countQueries(slice)
    await add(9)
    assert.equal(await countQueries(page), pageWithOne)
    assert.equal(await countQueries(slice), sliceWithOne)
  })

  test('RTN-50 every page has the global group of the sidebar, active on the home page and the agenda, and the selector has no "All tanks"', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumWithLog({}, user)
    const globalLinks = (html: string) =>
      [...html.matchAll(/<a([^>]*\sdata-global[^>]*)>([\s\S]*?)<\/a>/g)].map(
        ([, attributes, label]) =>
          `${attributes.match(/href="([^"]*)"/)?.[1]} ${label.replace(/<[^>]*>/g, '').trim()}${
            /aria-current="page"/.test(attributes) ? ' active' : ''
          }`
      )

    for (const [url, expected] of [
      ['/', ['/ Accueil active', '/agenda Agenda']],
      ['/agenda', ['/ Accueil', '/agenda Agenda active']],
      [`/vivariums/${vivarium.id}`, ['/ Accueil', '/agenda Agenda']],
      [`/vivariums/${vivarium.id}/todo`, ['/ Accueil', '/agenda Agenda']],
      ['/profile', ['/ Accueil', '/agenda Agenda']],
    ] as const) {
      const response = await client.get(url).loginAs(user)
      response.assertStatus(200)
      const html = renderedPage(response)
      assert.deepEqual(globalLinks(html), [...expected], url)
      assert.notInclude(textOf(html), 'Tous les bacs', url)
    }
    const home = pageText(await client.get('/').loginAs(user))
    assert.include(home, 'Choisir un bac')
    const todo = pageText(await client.get(`/vivariums/${vivarium.id}/todo`).loginAs(user))
    assert.include(todo, 'Tableau de bord À faire Activité Population Réglages')
  })
})
