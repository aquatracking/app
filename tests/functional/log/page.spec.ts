import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import type { ApiResponse } from '@japa/api-client'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { fieldErrors, renderedPage, selectedOptions, textOf } from '#tests/helpers/responses'
import {
  entriesOf,
  logEntries,
  logPage,
  logProps,
  logUrl,
  postEntry,
  renderedEntries,
  storeEntry,
  terrarium,
  vivariumWithLog,
} from '#tests/helpers/log'

/**
 * Days of the log as rendered by the server (SSR): their local date and
 * their header.
 */
function renderedDays(response: ApiResponse) {
  return [
    ...renderedPage(response).matchAll(
      /<section[^>]*\sdata-day="([^"]*)"[^>]*>\s*<h2[^>]*>(.*?)<\/h2>/g
    ),
  ].map(([, date, header]) => `${date} ${textOf(header)}`)
}

/**
 * Texts of the buttons of a page as rendered by the server (SSR).
 */
function renderedButtons(response: ApiResponse) {
  return [...renderedPage(response).matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map(
    ([, button]) => textOf(button)
  )
}

test.group('Log page', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('LOG-11 the log lists the entries from the most recent, 20 days per page, a day never split', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const start = DateTime.fromISO('2026-01-01T08:00:00Z', { zone: 'utc' })
    for (let day = 0; day < 25; day++) {
      await storeEntry(vivarium, user, 'pruning', start.plus({ days: day }).toISO()!)
    }
    /**
     * 25 more entries on the most recent day: 26 on that day.
     */
    for (let minute = 1; minute <= 25; minute++) {
      await storeEntry(
        vivarium,
        user,
        'pruning',
        start.plus({ days: 24, minutes: minute }).toISO()!
      )
    }

    const first = await logProps(client, user, vivarium)
    const second = await logProps(client, user, vivarium, { page: 2 })

    const days = ({ entries }: typeof first) => [
      ...new Set(entries.map(({ localOccurredAt }) => localOccurredAt.slice(0, 10))),
    ]
    assert.lengthOf(days(first), 20)
    assert.lengthOf(first.entries, 45)
    assert.equal(first.entries[0].occurredAt, '2026-01-25T08:25:00Z')
    assert.equal(first.entries[25].occurredAt, '2026-01-25T08:00:00Z')
    assert.equal(first.entries[44].occurredAt, '2026-01-06T08:00:00Z')
    assert.deepEqual(first.pagination, { currentPage: 1, lastPage: 2 })
    assert.deepEqual(
      second.entries.map(({ occurredAt }) => occurredAt),
      [
        '2026-01-05T08:00:00Z',
        '2026-01-04T08:00:00Z',
        '2026-01-03T08:00:00Z',
        '2026-01-02T08:00:00Z',
        '2026-01-01T08:00:00Z',
      ]
    )
    assert.deepEqual(second.pagination, { currentPage: 2, lastPage: 2 })
    const sorted = [...first.entries].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    assert.deepEqual(first.entries, sorted)
  })

  test('LOG-11 a page beyond the last one redirects to the last one', async ({ client }) => {
    const { user, vivarium } = await vivariumWithLog()
    const start = DateTime.fromISO('2026-01-01T08:00:00Z', { zone: 'utc' })
    for (let day = 0; day < 21; day++) {
      await storeEntry(vivarium, user, 'pruning', start.plus({ days: day }).toISO()!)
    }

    const response = await client
      .get(logUrl(vivarium))
      .qs({ page: 5 })
      .withInertia()
      .loginAs(user)
      .redirects(0)

    response.assertHeader('location', `${logUrl(vivarium)}?page=2`)
  })

  test('LOG-12 an entry is listed under its local day in the time zone of the user', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr', timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    await storeEntry(vivarium, user, 'pruning', '2026-12-03T23:30:00Z')

    assert.deepEqual(renderedDays(await logPage(client, user, vivarium)), [
      '2026-12-04 Vendredi 4 décembre 2026',
    ])

    user.timezone = 'America/Toronto'
    await user.save()
    assert.deepEqual(renderedDays(await logPage(client, user, vivarium)), [
      '2026-12-03 Jeudi 3 décembre 2026',
    ])
  })

  test('LOG-12 a page stops at the end of its last local day where summer time starts at midnight', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'America/Santiago' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    /**
     * In Santiago, September 6, 2026 starts at 01:00: midnight does not
     * exist. Half past midnight on the 7th is on the first page, with the
     * 19 days after it, and not again on the second with the 6th.
     */
    const start = DateTime.fromISO('2026-09-08T15:00:00Z', { zone: 'utc' })
    for (let day = 0; day < 19; day++) {
      await storeEntry(vivarium, user, 'pruning', start.plus({ days: day }).toISO()!)
    }
    await storeEntry(vivarium, user, 'pruning', '2026-09-07T03:30:00Z')
    await storeEntry(vivarium, user, 'pruning', '2026-09-06T15:00:00Z')

    const second = await logEntries(client, user, vivarium, { page: 2 })

    assert.deepEqual(
      second.map(({ localOccurredAt }) => localOccurredAt),
      ['2026-09-06T12:00']
    )
  })

  test('LOG-13 the category filter lists only its entries, pages on the days that have some and is the choice of the filter', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const start = DateTime.fromISO('2026-01-01T08:00:00Z', { zone: 'utc' })
    for (let day = 0; day < 50; day++) {
      await storeEntry(vivarium, user, 'pruning', start.plus({ days: day }).toISO()!)
    }
    for (let day = 0; day < 21; day++) {
      await storeEntry(vivarium, user, 'water_change', start.plus({ days: day * 2 }).toISO()!, {
        volumeLiters: 20,
      })
    }
    const qs = { category: 'water_change' }

    const first = await logProps(client, user, vivarium, qs)
    const second = await logProps(client, user, vivarium, { ...qs, page: 2 })

    assert.lengthOf(first.entries, 20)
    assert.deepEqual([...new Set(first.entries.map(({ category }) => category))], ['water_change'])
    assert.deepEqual(first.pagination, { currentPage: 1, lastPage: 2 })
    assert.deepEqual(
      second.entries.map(({ category, occurredAt }) => `${occurredAt} ${category}`),
      ['2026-01-01T08:00:00Z water_change']
    )
    assert.equal(first.category, 'water_change')
    assert.deepEqual(selectedOptions(await logPage(client, user, vivarium, qs), 'log-category'), [
      'water_change',
    ])
    const unfiltered = await logProps(client, user, vivarium)
    assert.equal(unfiltered.pagination.lastPage, 3)
  })

  test(
    'LOG-13 the category {category} on a {kind} lists nothing, with all the categories as the choice of the filter'
  )
    .with([
      { kind: 'aquarium', category: 'feeding' },
      { kind: 'terrarium', category: 'water_change' },
      { kind: 'terrarium', category: 'top_off' },
    ] as const)
    .run(async ({ client, assert }, { kind, category }) => {
      const { user, vivarium } = kind === 'terrarium' ? await terrarium() : await vivariumWithLog()
      await storeEntry(vivarium, user, 'pruning', '2026-01-15T18:00:00Z')

      const props = await logProps(client, user, vivarium, { category })
      const page = await logPage(client, user, vivarium, { category })

      assert.deepEqual(props.entries, [])
      assert.isNull(props.category)
      assert.deepEqual(selectedOptions(page, 'log-category'), [''])
      assert.include(textOf(renderedPage(page)), 'All categories')
      assert.include(textOf(renderedPage(page)), 'No entry of this category')
    })

  test('LOG-14 a log without entry shows its empty state and "New entry", a filter without result says so', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    const empty = await logPage(client, user, vivarium)
    assert.include(textOf(renderedPage(empty)), 'The log is empty')
    assert.notInclude(textOf(renderedPage(empty)), 'No entry of this category')
    assert.deepEqual(
      renderedButtons(empty).filter((button) => button === 'New entry'),
      ['New entry', 'New entry']
    )

    await storeEntry(vivarium, user, 'pruning', '2026-01-15T18:00:00Z')
    const filtered = await logPage(client, user, vivarium, { category: 'water_change' })
    assert.include(textOf(renderedPage(filtered)), 'No entry of this category')
    assert.notInclude(textOf(renderedPage(filtered)), 'The log is empty')
    assert.deepEqual(renderedEntries(filtered), [])
  })

  test('LOG-15 the share of a water change is computed from the current net volume of the tank', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    for (const [hour, volumeLiters] of [
      [18, 90],
      [17, 20.7],
      [16, 0.4],
      [15, 0.6],
    ]) {
      await storeEntry(vivarium, user, 'water_change', `2026-01-15T${hour}:00:00Z`, {
        volumeLiters,
      })
    }

    const entries = await logEntries(client, user, vivarium)
    const percents = entries.map((entry) => entry.waterChangePercent)
    assert.deepEqual(percents, [150, 35, 0, 1])
    assert.deepEqual(renderedEntries(await logPage(client, user, vivarium)), [
      "Changement d'eau – 90 L · 150 % 18:00",
      "Changement d'eau – 20,7 L · 35 % 17:00",
      "Changement d'eau – 0,4 L · < 1 % 16:00",
      "Changement d'eau – 0,6 L · 1 % 15:00",
    ])

    vivarium.volumeLiters = 120
    await vivarium.save()
    assert.equal(
      renderedEntries(await logPage(client, user, vivarium))[0],
      "Changement d'eau – 90 L · 75 % 18:00"
    )
  })

  test('LOG-16 the author of an entry is shown on a shared vivarium, and for the entry of another user on one that is not', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ firstName: 'Ada', lastName: 'Lovelace' }).create()
    const member = await UserFactory.merge({ firstName: 'Grace', lastName: 'Hopper' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    const membership = await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    await storeEntry(vivarium, owner, 'pruning', '2026-01-15T18:00:00Z')
    await storeEntry(vivarium, member, 'pruning', '2026-01-15T17:00:00Z')
    const authors = async () => {
      const entries = await logEntries(client, user, vivarium)
      return entries.map(({ author }) => author)
    }

    assert.deepEqual(await authors(), [{ name: 'Ada Lovelace' }, { name: 'Grace Hopper' }])
    assert.deepEqual(renderedEntries(await logPage(client, user, vivarium)), [
      'Pruning 6:00 PM by Ada Lovelace',
      'Pruning 5:00 PM by Grace Hopper',
    ])

    /**
     * No member any more: the entry of the former member keeps its name.
     */
    await membership.delete()
    assert.deepEqual(await authors(), [null, { name: 'Grace Hopper' }])
    assert.deepEqual(renderedEntries(await logPage(client, user, vivarium)), [
      'Pruning 6:00 PM',
      'Pruning 5:00 PM by Grace Hopper',
    ])
  })

  test('LOG-16 once the account of its author is deleted, the entry stays and shows "deleted account"', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ isAdmin: true }).create()
    const member = await UserFactory.create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    await storeEntry(vivarium, member, 'pruning', '2026-01-15T18:00:00Z')

    await client
      .delete(`/admin/users/${member.id}`)
      .withInertia()
      .header('referer', '/admin/users')
      .form({ email: member.email })
      .withCsrfToken()
      .loginAs(owner)
      .redirects(0)

    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z pruning'])
    const [{ author }] = await logEntries(client, user, vivarium)
    assert.deepEqual(author, { name: null })
    assert.deepEqual(renderedEntries(await logPage(client, user, vivarium)), [
      'Pruning 6:00 PM by deleted account',
    ])
  })

  test('LOG-30 the dashboard and a chart have "Add" as their main action, the log "New entry", none on an archived vivarium', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const tracked = await app.container.make(TrackedMeasureService)
    await tracked.add(vivarium, 'ph')
    const actions = async (page: string) => {
      const response = await client.get(`/vivariums/${vivarium.id}${page}`).loginAs(user)
      response.assertStatus(200)
      return renderedButtons(response).filter((button) =>
        ['Add', 'New entry', 'New reading'].includes(button)
      )
    }

    assert.deepEqual(await actions(''), ['Add'])
    assert.deepEqual(await actions('/charts/ph'), ['Add'])
    assert.deepEqual(await actions('/log'), ['New entry', 'New entry'])

    await storeEntry(vivarium, user, 'pruning', '2026-01-15T18:00:00Z')
    assert.deepEqual(await actions('/log'), ['New entry'])

    vivarium.archivedAt = DateTime.now()
    await vivarium.save()
    assert.deepEqual(await actions(''), [])
    assert.deepEqual(await actions('/charts/ph'), [])
    assert.deepEqual(await actions('/log'), [])
  })

  test('LOG-31 an entry created from the dashboard or a chart goes back to the dashboard, from the log to its first page', async ({
    client,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const waterChange = {
      category: 'water_change',
      occurredAt: '2026-01-15T18:00',
      volumeLiters: '20',
    }
    const created = { type: 'success', message: 'Entry added to the log.' }

    const fromDashboard = await postEntry(client, user, vivarium, waterChange)
    fromDashboard.assertHeader('location', `/vivariums/${vivarium.id}`)
    fromDashboard.assertFlashMessage('notification', created)

    const fromLog = await postEntry(client, user, vivarium, { ...waterChange, from: 'log' })
    fromLog.assertHeader('location', logUrl(vivarium))
    fromLog.assertFlashMessage('notification', created)

    const sameCategory = await postEntry(
      client,
      user,
      vivarium,
      { ...waterChange, from: 'log' },
      { category: 'water_change', page: 3 }
    )
    sameCategory.assertHeader('location', `${logUrl(vivarium)}?category=water_change`)

    const otherCategory = await postEntry(
      client,
      user,
      vivarium,
      { category: 'pruning', occurredAt: '2026-01-15T18:00', from: 'log' },
      { category: 'water_change' }
    )
    otherCategory.assertHeader('location', logUrl(vivarium))
  })

  test('LOG-38 the log of an English-speaking user shows "Water change" and "New entry", a refusal is in the language of the user', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'en' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    await storeEntry(vivarium, user, 'water_change', '2026-01-15T18:00:00Z', { volumeLiters: 20 })
    const refusal = async () =>
      fieldErrors(
        await postEntry(client, user, vivarium, {
          category: 'water_change',
          occurredAt: '2026-01-15T18:00',
        }),
        'volumeLiters'
      )

    const english = await logPage(client, user, vivarium)
    assert.deepEqual(renderedEntries(english), ['Water change – 20 L · 33% 6:00 PM'])
    assert.include(renderedButtons(english), 'New entry')
    assert.deepEqual(await refusal(), ['This field is required'])

    user.locale = 'fr'
    await user.save()
    const french = await logPage(client, user, vivarium)
    assert.deepEqual(renderedEntries(french), ["Changement d'eau – 20 L · 33 % 18:00"])
    assert.include(renderedButtons(french), 'Nouvelle entrée')
    assert.deepEqual(await refusal(), ['Ce champ est obligatoire'])
  })
})
