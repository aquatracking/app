import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import VivariumMember from '#models/vivarium_member'
import { NO_TARGET_RANGE } from '#models/tracked_measure'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { callTool, connectApp, mcpRequest } from '#tests/helpers/assistants'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import {
  before,
  countQueries,
  dueStatusesOf,
  schedulesOf,
  setSchedule,
  todoOf,
  trackedMeasureOf,
} from '#tests/helpers/schedule'

/**
 * The schedule through the tools of the MCP server
 * (docs/features/14-measure-schedule.md, docs/features/08-mcp.md).
 */

const NOW = '2026-12-10T12:00:00Z'

interface AssistantTrackedMeasure {
  code: string
  measureEveryDays: number | null
  staleAfterDays: number | null
  dueAt: { utc: string; local: string } | null
  dueStatus: string | null
}

async function trackedMeasuresOf(
  client: Parameters<typeof callTool>[0],
  token: string,
  id: string
) {
  const { data } = await callTool(client, token, 'get_vivarium', { vivariumId: id })
  return Object.fromEntries(
    (data.trackedMeasures as AssistantTrackedMeasure[]).map(({ code, ...schedule }) => [
      code,
      {
        measureEveryDays: schedule.measureEveryDays,
        staleAfterDays: schedule.staleAfterDays,
        dueAt: schedule.dueAt,
        dueStatus: schedule.dueStatus,
      },
    ])
  )
}

async function namedVivarium(user: User, name: string, ages: Record<string, number | null>) {
  const { vivarium } = await vivariumTracking(Object.keys(ages), user)
  await vivarium.merge({ name }).save()
  for (const [code, days] of Object.entries(ages)) {
    if (days !== null) {
      await storeMeasures(vivarium, before(NOW, { days }), { [code]: 7 })
    }
  }
  return vivarium
}

async function rangeOf(vivarium: Vivarium, code: string) {
  const trackedMeasure = await trackedMeasureOf(vivarium, code)
  return trackedMeasure.targetRange
}

test.group('Measure schedule: assistants', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('SCH-26 get_vivarium returns the durations, the due date in both forms and the level of each tracked measure, the same as its tile', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { vivarium } = await vivariumTracking(['no3', 'ph', 'gh', 'kh'], user)
    await storeMeasures(vivarium, '2026-12-01T18:00:00Z', { no3: 10, ph: 7, gh: 8 })
    await setSchedule(vivarium, 'ph', { staleAfterDays: 30 })
    await setSchedule(vivarium, 'gh', {})
    const { token } = await connectApp(user)

    const trackedMeasures = await trackedMeasuresOf(client, token, vivarium.id)

    assert.deepEqual(trackedMeasures, {
      no3: {
        measureEveryDays: 7,
        staleAfterDays: 14,
        dueAt: { utc: '2026-12-08T18:00:00Z', local: '2026-12-08T19:00' },
        dueStatus: 'due',
      },
      /**
       * Without rhythm, then without any duration, then without measure.
       */
      ph: { measureEveryDays: null, staleAfterDays: 30, dueAt: null, dueStatus: null },
      gh: { measureEveryDays: null, staleAfterDays: null, dueAt: null, dueStatus: null },
      kh: { measureEveryDays: 14, staleAfterDays: 30, dueAt: null, dueStatus: 'due' },
    })
    const tiles = await dueStatusesOf(client, user, vivarium)
    assert.deepEqual(
      tiles,
      Object.fromEntries(
        Object.entries(trackedMeasures).map(([code, { dueStatus }]) => [code, dueStatus])
      )
    )

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    assert.deepEqual(await trackedMeasuresOf(client, token, vivarium.id), {
      no3: { measureEveryDays: 7, staleAfterDays: 14, dueAt: null, dueStatus: null },
      ph: { measureEveryDays: null, staleAfterDays: 30, dueAt: null, dueStatus: null },
      gh: { measureEveryDays: null, staleAfterDays: null, dueAt: null, dueStatus: null },
      kh: { measureEveryDays: 14, staleAfterDays: 30, dueAt: null, dueStatus: null },
    })
  })

  test('SCH-27 list_vivariums returns dueTypes and staleTypes as the "To do" line of each vivarium, empty when archived or without level, with a constant number of queries', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { token } = await connectApp(user)
    await namedVivarium(user, 'Mixed', { ph: 20, no3: 20, kh: 20, gh: 70 })
    const list = () => callTool(client, token, 'list_vivariums')
    const types = async () => {
      const { data } = await list()
      return data.vivariums as { name: string; staleTypes: string[]; dueTypes: string[] }[]
    }

    /**
     * The first call also records the use of the connected app.
     */
    await countQueries(list)
    const withOne = await countQueries(list)

    await namedVivarium(user, 'Fine', { no3: 1, ph: 1 })
    const archived = await namedVivarium(user, 'Archived', { no3: 365 })
    await archived.merge({ archivedAt: DateTime.now() }).save()
    for (const name of ['B', 'C', 'D', 'E', 'F', 'G', 'H']) {
      await namedVivarium(user, name, { no3: 20, ph: 20 })
    }

    assert.equal(await countQueries(list), withOne)
    const listed = await types()
    assert.lengthOf(listed, 10)
    const lines = listed.map(
      ({ name, staleTypes, dueTypes }) =>
        `${name} stale=${staleTypes.join(',')} due=${dueTypes.join(',')}`
    )
    assert.includeMembers(lines, [
      'Mixed stale=no3,gh due=ph,kh',
      'Fine stale= due=',
      'Archived stale= due=',
      'B stale=no3 due=ph',
    ])
    /**
     * As many types as on each line of the home page.
     */
    const counted = listed.map(
      ({ name, staleTypes, dueTypes }) =>
        `${name} stale=${staleTypes.length} due=${dueTypes.length}`
    )
    const todo = await todoOf(client, user)
    assert.lengthOf(todo, 8)
    assert.includeMembers(counted, todo)
  })

  test('SCH-28 set_target_range changes only the durations sent, removes a null one, returns the schedule and refuses a call without any field', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumTracking(['no3'], user)
    await storeMeasures(vivarium, before(NOW, { days: 5 }), { no3: 10 })
    const { token } = await connectApp(user)
    const bounds = { ...NO_TARGET_RANGE, targetMax: 25, alertMax: 50 }
    const set = (changes: Record<string, number | null>) =>
      callTool(client, token, 'set_target_range', {
        vivariumId: vivarium.id,
        type: 'no3',
        ...changes,
      })
    const scheduleIn = ({ data }: Awaited<ReturnType<typeof set>>) => ({
      measureEveryDays: data.measureEveryDays,
      staleAfterDays: data.staleAfterDays,
      dueAt: data.dueAt,
      dueStatus: data.dueStatus,
    })

    const every = await set({ measureEveryDays: 3 })
    assert.deepEqual(await schedulesOf(vivarium), { no3: [3, 14] })
    assert.deepEqual(await rangeOf(vivarium, 'no3'), bounds)
    assert.deepEqual(scheduleIn(every), {
      measureEveryDays: 3,
      staleAfterDays: 14,
      dueAt: { utc: '2026-12-08T12:00:00Z', local: '2026-12-08T12:00' },
      dueStatus: 'due',
    })

    const noStale = await set({ staleAfterDays: null })
    assert.deepEqual(await schedulesOf(vivarium), { no3: [3, null] })
    assert.deepEqual(await rangeOf(vivarium, 'no3'), bounds)
    assert.equal(scheduleIn(noStale).staleAfterDays, null)

    const bound = await set({ alertMax: 40 })
    assert.deepEqual(await schedulesOf(vivarium), { no3: [3, null] })
    assert.deepEqual(await rangeOf(vivarium, 'no3'), { ...bounds, alertMax: 40 })
    assert.equal(bound.data.alertMax, 40)

    const later = await set({ measureEveryDays: 10 })
    assert.deepEqual(scheduleIn(later), {
      measureEveryDays: 10,
      staleAfterDays: null,
      dueAt: { utc: '2026-12-15T12:00:00Z', local: '2026-12-15T12:00' },
      dueStatus: null,
    })

    const refused = await set({})
    assert.isTrue(refused.isError)
    assert.equal(refused.text, 'Indiquez au moins une borne ou une durée à modifier.')
    assert.deepEqual(await schedulesOf(vivarium), { no3: [10, null] })
  })

  test('SCH-29 set_target_range refuses invalid durations, an untracked type, an archived vivarium, a member and the vivarium of another user, and changes nothing', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumTracking(['no3'], user)
    const { token } = await connectApp(user)
    const set = (bearer: string, args: Record<string, unknown>) =>
      callTool(client, bearer, 'set_target_range', {
        vivariumId: vivarium.id,
        type: 'no3',
        ...args,
      })
    const untouched = async (label: string) =>
      assert.deepEqual(await schedulesOf(vivarium), { no3: [7, 14] }, label)

    const days = 'Saisissez un nombre entier de jours, de 1 à 365'
    for (const [args, message] of [
      [{ measureEveryDays: 0 }, `measureEveryDays: ${days}`],
      [{ staleAfterDays: 366 }, `staleAfterDays: ${days}`],
      [{ measureEveryDays: 2.5 }, `measureEveryDays: ${days}`],
      [
        { measureEveryDays: 15 },
        'staleAfterDays: Saisissez une durée au moins égale au rythme (15 jours)',
      ],
      [
        { staleAfterDays: 6 },
        'staleAfterDays: Saisissez une durée au moins égale au rythme (7 jours)',
      ],
      [{ type: 'ph', measureEveryDays: 3 }, "Ce paramètre n'est pas suivi sur ce bac."],
    ] as const) {
      const refused = await set(token, args)
      assert.isTrue(refused.isError, JSON.stringify(args))
      assert.include(refused.text, message)
      await untouched(JSON.stringify(args))
    }

    const member = await UserFactory.merge({ locale: 'fr' }).create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    const memberApp = await connectApp(member)
    const asMember = await set(memberApp.token, { measureEveryDays: 3 })
    assert.isTrue(asMember.isError)
    assert.equal(asMember.text, 'Réservé au propriétaire du bac.')
    await untouched('member')

    const stranger = await UserFactory.merge({ locale: 'fr' }).create()
    const strangerApp = await connectApp(stranger)
    const asStranger = await set(strangerApp.token, { measureEveryDays: 3 })
    assert.isTrue(asStranger.isError)
    assert.equal(asStranger.text, 'Bac introuvable.')
    await untouched('stranger')

    /**
     * A rhythm above the staleness saved is accepted when the same call
     * removes the staleness.
     */
    const accepted = await set(token, { measureEveryDays: 20, staleAfterDays: null })
    assert.isFalse(accepted.isError, accepted.text)
    assert.deepEqual(await schedulesOf(vivarium), { no3: [20, null] })

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    const archived = await set(token, { measureEveryDays: 3 })
    assert.isTrue(archived.isError)
    assert.equal(archived.text, 'Ce bac est archivé : désarchivez-le pour le modifier.')
    assert.deepEqual(await schedulesOf(vivarium), { no3: [20, null] })
  })

  test('SCH-30 the tools and the instructions of the server tell the rhythm and the staleness', async ({
    client,
    assert,
  }) => {
    const { token } = await connectApp(await UserFactory.create())

    const tools = await mcpRequest(client, token, { method: 'tools/list', params: {} })
    const descriptions = Object.fromEntries(
      (tools.body().result.tools as { name: string; description: string }[]).map(
        ({ name, description }) => [name, description]
      )
    )
    for (const name of ['set_target_range', 'get_vivarium']) {
      assert.include(descriptions[name], 'measureEveryDays (how often it is to be measured again)')
      assert.include(descriptions[name], 'staleAfterDays (after how long its last value is too old')
    }
    assert.include(descriptions.list_vivariums, 'due to be measured again (dueTypes')
    assert.include(descriptions.list_vivariums, 'whose last value is stale (staleTypes')

    const server = await mcpRequest(client, token, { method: 'server/discover', params: {} })
    assert.include(
      server.body().result.instructions,
      "Start with list_vivariums to get the tanks, the user's time zone and local time, and which parameters of each tank are due to be measured again or stale."
    )
  })
})
