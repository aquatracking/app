import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { ApiClient } from '@japa/api-client'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { activityUrl } from '#tests/helpers/activity'
import { fieldErrors } from '#tests/helpers/responses'
import { postReading, storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  deleteEntry,
  postEntry,
  putEntry,
  storeEntry,
  terrarium,
  vivariumWithLog,
} from '#tests/helpers/log'
import {
  plannedUrl,
  sendForm,
  storePlanned,
  storeTask,
  tasksUrl,
  todoUrl,
} from '#tests/helpers/routine'
import {
  movementForm,
  populationUrl,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * The data of the window "Add" and of "Done"
 * (app/helpers/window_props.ts).
 */
const WINDOW_PROPS = [
  'windowVivariumId',
  'readingFields',
  'logCategories',
  'doseUnits',
  'recurrenceOptions',
  'recurringTaskOptions',
  'plannedEntryOptions',
  'inhabitantOptions',
  'productSuggestions',
  'taskSuggestions',
]

interface WindowData {
  windowVivariumId: string | null
  readingFields: { code: string }[]
  logCategories: { code: string }[]
  doseUnits: string[]
  recurrenceOptions: unknown
  recurringTaskOptions: { id: string }[]
  plannedEntryOptions: { id: string }[]
  inhabitantOptions: { id: string }[]
  productSuggestions: unknown[]
  taskSuggestions: string[]
}

/**
 * Every page of a vivarium, with its component.
 */
function pagesOf(vivarium: Vivarium, inhabitant: { id: string }) {
  const url = `/vivariums/${vivarium.id}`
  return [
    [url, 'vivariums/show'],
    [`${url}/charts/ph`, 'charts/show'],
    [todoUrl(vivarium), 'todo/index'],
    [activityUrl(vivarium), 'activity/index'],
    [populationUrl(vivarium), 'inhabitants/index'],
    [populationUrl(vivarium, inhabitant), 'inhabitants/show'],
    [`${url}/photos`, 'photos/index'],
    [`${url}/edit`, 'vivariums/edit'],
    [`${url}/tracked-measures`, 'tracked_measures/index'],
    [`${url}/devices`, 'devices/index'],
    [`${url}/members`, 'vivarium_members/index'],
  ]
}

/**
 * The partial reload that loads the data of the window on its opening.
 */
function openWindow(client: ApiClient, user: User, url: string, component: string) {
  return client
    .get(url)
    .withInertia()
    .header('x-inertia-partial-component', component)
    .header('x-inertia-partial-data', WINDOW_PROPS.join(','))
    .loginAs(user)
}

async function windowData(client: ApiClient, user: User, url: string, component: string) {
  const response = await openWindow(client, user, url, component)
  response.assertStatus(200)
  return response.inertiaProps as unknown as WindowData
}

/**
 * A vivarium with one of each thing the window lists.
 */
async function vivariumToWriteIn(user?: User) {
  const tracked = await vivariumTracking(['ph', 'kh'], user)
  const { vivarium } = tracked
  const inhabitant = await storeInhabitant(vivarium, { species: 'Guppy' })
  const task = await storeTask(
    vivarium,
    { category: 'maintenance', task: 'Filter' },
    { frequency: 'day', startsOn: '2026-12-01' }
  )
  const planned = await storePlanned(vivarium, { category: 'pruning' })
  await storeEntry(vivarium, tracked.user, 'product', '2026-01-15T18:00:00Z', {
    productName: 'Prime',
  })
  await storeEntry(vivarium, tracked.user, 'maintenance', '2026-01-15T18:00:00Z', { task: 'Pump' })
  return { ...tracked, inhabitant, task, planned }
}

test.group('Window "Add": data', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('UIX-12 the data of the window are absent from the first render of every page of a vivarium and present after their partial reload, for the owner and a member', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant, task, planned } = await vivariumToWriteIn()
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    await vivariumToWriteIn(user)

    for (const [url, component] of pagesOf(vivarium, inhabitant)) {
      for (const viewer of url.endsWith('/edit') || url.endsWith('/tracked-measures')
        ? [user]
        : [user, member]) {
        const page = await client.get(url).withInertia().loginAs(viewer)
        page.assertStatus(200)
        page.assertInertiaComponent(component)
        for (const prop of WINDOW_PROPS) {
          assert.notProperty(page.inertiaProps, prop, url)
        }

        const data = await windowData(client, viewer, url, component)
        assert.equal(data.windowVivariumId, vivarium.id, url)
        assert.deepEqual(
          data.readingFields.map(({ code }) => code),
          ['ph', 'kh'],
          url
        )
        assert.include(
          data.logCategories.map(({ code }) => code),
          'water_change'
        )
        assert.isNotEmpty(data.doseUnits)
        assert.isNotEmpty(data.recurrenceOptions)
        assert.deepEqual(
          [data.recurringTaskOptions, data.plannedEntryOptions, data.inhabitantOptions].map(
            (options) => options.map(({ id }) => id)
          ),
          [[task.id], [planned.id], [inhabitant.id]],
          url
        )
        assert.lengthOf(data.productSuggestions, 1, url)
        assert.include(data.taskSuggestions, 'Pump')
      }
    }
  })

  test('UIX-12 the window of a terrarium gets only the categories valid for it', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await terrarium()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Gecko' })

    for (const [url, component] of pagesOf(vivarium, inhabitant)) {
      if (component === 'charts/show') continue
      const { logCategories } = await windowData(client, user, url, component)
      assert.deepEqual(
        logCategories.map(({ code }) => code),
        ['product', 'maintenance', 'pruning', 'note', 'inhabitants'],
        url
      )
    }
  })

  test('UIX-12 the window gets nothing to write on an archived vivarium, and the vivarium of another user is not found', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await vivariumToWriteIn()
    const stranger = await UserFactory.create()
    for (const [url, component] of pagesOf(vivarium, inhabitant)) {
      const response = await openWindow(client, stranger, url, component)
      response.assertStatus(404)
      for (const prop of WINDOW_PROPS) {
        assert.notProperty(response.inertiaProps, prop, url)
      }
    }

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    for (const [url, component] of pagesOf(vivarium, inhabitant)) {
      /**
       * The "General" tab only changes the vivarium: refused.
       */
      if (component === 'vivariums/edit') continue
      const data = await windowData(client, user, url, component)
      assert.isNull(data.windowVivariumId, url)
      for (const prop of [
        'readingFields',
        'logCategories',
        'recurringTaskOptions',
        'plannedEntryOptions',
        'inhabitantOptions',
        'productSuggestions',
        'taskSuggestions',
      ] as const) {
        assert.deepEqual(data[prop], [], `${url} ${prop}`)
      }
    }
  })

  test('UIX-12 on the global agenda, "Done" gets the data of the vivarium of its line, and nothing of one the user does not see or that is archived', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, planned } = await vivariumToWriteIn()
    const { vivarium: own, planned: ownPlanned } = await vivariumToWriteIn(user)
    const { vivarium: unseen } = await vivariumToWriteIn()
    const { vivarium: archived } = await vivariumToWriteIn(user)
    await archived.merge({ archivedAt: DateTime.now() }).save()
    const load = (id: string) => windowData(client, user, `/agenda?vivarium=${id}`, 'agenda/index')

    const page = await client.get('/agenda').withInertia().loginAs(user)
    page.assertStatus(200)
    for (const prop of WINDOW_PROPS) {
      assert.notProperty(page.inertiaProps, prop)
    }
    for (const [{ id }, expected] of [
      [vivarium, planned],
      [own, ownPlanned],
    ] as const) {
      const data = await load(id)
      assert.equal(data.windowVivariumId, id)
      assert.deepEqual(
        data.plannedEntryOptions.map((option) => option.id),
        [expected.id]
      )
    }
    for (const id of [unseen.id, archived.id, 'unknown']) {
      const data = await load(id)
      assert.isNull(data.windowVivariumId, id)
      assert.isEmpty(data.readingFields)
      assert.isEmpty(data.logCategories)
      assert.isEmpty(data.recurringTaskOptions)
      assert.isEmpty(data.plannedEntryOptions)
      assert.isEmpty(data.inhabitantOptions)
      assert.isEmpty(data.productSuggestions)
      assert.isEmpty(data.taskSuggestions)
    }
  })
})

/**
 * Creates a reading, an entry of the log, a planned entry and a recurring
 * task from the page "qs" designates, and returns where each leads back.
 */
async function createFrom(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  qs: Record<string, string>
) {
  const query = `?${new URLSearchParams(qs)}`
  const reading = await postReading(
    client,
    user,
    vivarium,
    { measuredAt: '2026-01-15T18:00', values: { ph: '7' } },
    qs
  )
  const entry = await postEntry(
    client,
    user,
    vivarium,
    { category: 'pruning', occurredAt: '2026-01-15T18:00' },
    qs
  )
  const planned = await sendForm(client, user, 'post', `${plannedUrl(vivarium)}${query}`, {
    category: 'pruning',
  })
  const task = await sendForm(client, user, 'post', `${tasksUrl(vivarium)}${query}`, {
    category: 'pruning',
    frequency: 'day',
    interval: '1',
    startsOn: DateTime.utc().plus({ days: 1 }).toISODate(),
  })
  await vivarium.related('measures').query().delete()
  return { reading, entry, planned, task }
}

test.group('Window "Add": way back', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('UIX-13 a reading, an entry, a planned entry and a task created from a page of the vivarium lead back to it', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const inhabitant = await storeInhabitant(vivarium, { species: 'Guppy' })
    const url = `/vivariums/${vivarium.id}`

    for (const [qs, expected] of [
      [{ from: 'dashboard' }, url],
      [{ from: 'chart', chart: 'ph' }, `${url}/charts/ph`],
      [{ from: 'chart', chart: 'ph', range: '7d' }, `${url}/charts/ph?range=7d`],
      [{ from: 'chart', chart: 'ph', range: 'https://evil.test' }, `${url}/charts/ph`],
      [{ from: 'todo' }, `${url}/todo`],
      [{ from: 'todo', tab: 'planned' }, `${url}/todo?tab=planned`],
      [{ from: 'todo', tab: 'https://evil.test' }, `${url}/todo`],
      [{ from: 'activity' }, `${url}/activity`],
      [{ from: 'population' }, `${url}/population`],
      [{ from: 'photos' }, `${url}/photos`],
      [{ from: 'photos', tab: 'hidden' }, `${url}/photos?tab=hidden`],
      [{ from: 'photos', tab: 'https://evil.test' }, `${url}/photos`],
      [{ from: 'inhabitant', inhabitant: inhabitant.id }, `${url}/population/${inhabitant.id}`],
      [{ from: 'settings', tab: 'general' }, `${url}/edit`],
      [{ from: 'settings', tab: 'tracked_measures' }, `${url}/tracked-measures`],
      [{ from: 'settings', tab: 'devices' }, `${url}/devices`],
      [{ from: 'settings', tab: 'members' }, `${url}/members`],
      [{ from: 'agenda' }, '/agenda'],
    ] as [Record<string, string>, string][]) {
      for (const [kind, response] of Object.entries(await createFrom(client, user, vivarium, qs))) {
        assert.equal(response.header('location'), expected, `${kind} ${JSON.stringify(qs)}`)
      }
    }
  })

  test('UIX-13 without "from", with an unknown one or with a URL, what is created leads back where it did: the dashboard, or "To do" for what is planned', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const { vivarium: other } = await vivariumWithLog({}, user)
    const url = `/vivariums/${vivarium.id}`

    for (const qs of [
      {},
      { from: 'unknown' },
      { from: 'https://evil.test' },
      { from: '//evil.test' },
      { from: `/vivariums/${other.id}` },
      { from: 'chart' },
      { from: 'chart', chart: '../../../profile' },
      { from: 'inhabitant', inhabitant: '//evil.test' },
      { from: 'settings', tab: 'unknown' },
      { from: 'settings', tab: 'constructor' },
    ] as Record<string, string>[]) {
      const back = await createFrom(client, user, vivarium, qs)
      const label = JSON.stringify(qs)
      assert.equal(back.reading.header('location'), url, label)
      assert.equal(back.entry.header('location'), url, label)
      assert.equal(back.planned.header('location'), `${url}/todo`, label)
      assert.equal(back.task.header('location'), `${url}/todo`, label)
    }
  })

  test('UIX-13 what is created from the activity leads back to the start of the list, with the filter only when it shows it', async ({
    client,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    const url = activityUrl(vivarium)

    for (const [index, [activity, expected]] of [
      ['tab=readings&type=ph&date=2026-01-10', `${url}?tab=readings&type=ph`],
      ['tab=readings&type=kh', url],
      ['tab=log', url],
    ].entries()) {
      const response = await postReading(
        client,
        user,
        vivarium,
        { measuredAt: `2026-01-15T18:0${index}`, values: { ph: '7' } },
        { from: 'activity', activity }
      )
      response.assertHeader('location', expected)
    }
    for (const [activity, expected] of [
      ['tab=log&category=pruning&date=2026-01-10', `${url}?tab=log&category=pruning`],
      ['tab=log&category=note', url],
      ['type=ph', url],
    ]) {
      const response = await postEntry(
        client,
        user,
        vivarium,
        { category: 'pruning', occurredAt: '2026-01-15T18:00' },
        { from: 'activity', activity }
      )
      response.assertHeader('location', expected)
    }
  })

  test('UIX-13 what is planned from the activity, which does not show it, leads back to the same tab, filter and date', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const activity = 'tab=log&category=note&date=2026-01-10'

    const { planned, task } = await createFrom(client, user, vivarium, {
      from: 'activity',
      activity,
    })

    assert.equal(planned.header('location'), `${activityUrl(vivarium)}?${activity}`)
    assert.equal(task.header('location'), `${activityUrl(vivarium)}?${activity}`)
  })

  test('UIX-13 an entry edited or deleted leads back to the page it was changed from, to the activity by default', async ({
    client,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Guppy' })
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-15T18:00:00Z')
    const form = { category: 'pruning', occurredAt: '2026-01-15T18:00' }
    const page = populationUrl(vivarium, inhabitant)

    for (const [qs, expected] of [
      [{ from: 'todo', tab: 'routine' }, `${todoUrl(vivarium)}?tab=routine`],
      [{ from: 'inhabitant', inhabitant: inhabitant.id }, page],
      [{ from: 'https://evil.test' }, activityUrl(vivarium)],
    ] as [Record<string, string>, string][]) {
      const edited = await putEntry(client, user, vivarium, entry.id, form, qs)
      edited.assertHeader('location', expected)
    }
    const deleted = await deleteEntry(client, user, vivarium, entry.id, { from: 'population' })
    deleted.assertHeader('location', populationUrl(vivarium))
  })

  test('UIX-13 giving up a planned inhabitant from its page leads to the population, its page being gone', async ({
    client,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const expected = await storeInhabitant(vivarium, { species: 'Rasbora' })
    const planned = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: expected.id,
      movement: 'arrival',
    })
    const qs = new URLSearchParams({ from: 'inhabitant', inhabitant: expected.id })

    const response = await sendForm(
      client,
      user,
      'delete',
      `${plannedUrl(vivarium, planned)}?${qs}`
    )

    response.assertHeader('location', populationUrl(vivarium))
  })

  test('UIX-13 a refused form stays on its page, with the query string of the page', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const inhabitant = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 2)
    await storeMeasures(vivarium, '2026-01-15T18:00:00Z', { ph: 7 })
    const chart = `/vivariums/${vivarium.id}/charts/ph?range=7d`
    const page = `${populationUrl(vivarium, inhabitant)}?page=1`
    const planned = `${todoUrl(vivarium)}?tab=planned`

    const reading = await postReading(
      client,
      user,
      vivarium,
      { measuredAt: '2026-01-15T19:00', values: { ph: '40' } },
      { from: 'chart', chart: 'ph', range: '7d' }
    ).header('referer', chart)
    const entry = await postEntry(client, user, vivarium, movementForm(inhabitant, 'death', null), {
      from: 'inhabitant',
      inhabitant: inhabitant.id,
    }).header('referer', page)
    const plan = await sendForm(
      client,
      user,
      'post',
      `${plannedUrl(vivarium)}?from=todo&tab=planned`,
      { category: 'unknown' },
      planned
    )

    reading.assertHeader('location', chart)
    entry.assertHeader('location', page)
    plan.assertHeader('location', planned)
    assert.isNotEmpty(fieldErrors(reading, 'values.ph'))
    assert.isNotEmpty(fieldErrors(entry, 'quantity'))
    assert.isNotEmpty(fieldErrors(plan, 'category'))
  })
})
