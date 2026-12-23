import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import app from '@adonisjs/core/services/app'
import type { ApiClient } from '@japa/api-client'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { activityUrl } from '#tests/helpers/activity'
import { reloadedProp, storeEntry, vivariumWithLog } from '#tests/helpers/log'

type ProductSuggestion = { name: string; dose: number | null; doseUnit: string | null }

/**
 * Pages that open the form of an entry, with their component.
 */
function formPages(vivarium: Vivarium) {
  return [
    [activityUrl(vivarium), 'activity/index'],
    [`/vivariums/${vivarium.id}`, 'vivariums/show'],
    [`/vivariums/${vivarium.id}/charts/ph`, 'charts/show'],
  ]
}

function productSuggestions(client: ApiClient, user: User, vivarium: Vivarium) {
  return reloadedProp<ProductSuggestion[]>(
    client,
    user,
    activityUrl(vivarium),
    'activity/index',
    'productSuggestions'
  )
}

function taskSuggestions(client: ApiClient, user: User, vivarium: Vivarium) {
  return reloadedProp<string[]>(
    client,
    user,
    activityUrl(vivarium),
    'activity/index',
    'taskSuggestions'
  )
}

/**
 * Vivariums around a user: their own, one shared with them, one of
 * theirs that is archived, one they never saw and one they left, in
 * which they still have entries.
 */
async function vivariumsAround() {
  const { user, vivarium: own } = await vivariumWithLog()
  const neighbour = await UserFactory.create()
  const { vivarium: shared } = await vivariumWithLog({}, neighbour)
  await VivariumMember.create({ vivariumId: shared.id, userId: user.id })
  const { vivarium: archived } = await vivariumWithLog({}, user)
  archived.archivedAt = DateTime.now()
  await archived.save()
  const { vivarium: hidden } = await vivariumWithLog({}, neighbour)
  const { vivarium: left } = await vivariumWithLog({}, neighbour)
  const membership = await VivariumMember.create({ vivariumId: left.id, userId: user.id })
  await membership.delete()
  return { user, neighbour, own, shared, archived, hidden, left }
}

test.group('Log suggestions', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('LOG-27 the product suggestions are absent from the first render of the log, the dashboard and a chart, and loaded by a partial reload', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const tracked = await app.container.make(TrackedMeasureService)
    await tracked.add(vivarium, 'ph')
    await storeEntry(vivarium, user, 'product', '2026-01-15T18:00:00Z', {
      productName: 'Seachem Prime',
    })

    for (const [url, component] of formPages(vivarium)) {
      const first = await client.get(url).withInertia().loginAs(user)
      first.assertStatus(200)
      assert.notProperty(first.inertiaProps, 'productSuggestions', url)
      assert.deepEqual(
        await reloadedProp(client, user, url, component, 'productSuggestions'),
        [{ name: 'Seachem Prime', dose: null, doseUnit: null }],
        url
      )
    }
  })

  test('LOG-28 the product suggestions are the names entered on the vivariums the user sees, once each with their latest case, from the most recent', async ({
    client,
    assert,
  }) => {
    const { user, neighbour, own, shared, archived, hidden, left } = await vivariumsAround()
    await storeEntry(own, user, 'product', '2026-01-10T08:00:00Z', { productName: 'Seachem Prime' })
    await storeEntry(shared, neighbour, 'product', '2026-01-12T08:00:00Z', {
      productName: 'SEACHEM PRIME',
    })
    await storeEntry(shared, neighbour, 'product', '2026-01-11T08:00:00Z', {
      productName: 'JBL Ferropol',
    })
    await storeEntry(archived, user, 'product', '2026-01-13T08:00:00Z', {
      productName: 'Easy-Life Profito',
    })
    await storeEntry(hidden, neighbour, 'product', '2026-01-14T08:00:00Z', {
      productName: 'Never seen',
    })
    await storeEntry(left, user, 'product', '2026-01-14T08:00:00Z', { productName: 'Left behind' })

    const suggestions = await productSuggestions(client, user, own)
    const names = suggestions.map(({ name }) => name)

    assert.deepEqual(names, ['Easy-Life Profito', 'SEACHEM PRIME', 'JBL Ferropol'])
  })

  test('LOG-28 at most 100 products are suggested, the most recently used', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const start = DateTime.fromISO('2026-01-01T08:00:00Z', { zone: 'utc' })
    await LogEntry.createMany(
      Array.from({ length: 105 }, (_, index) => ({
        vivariumId: vivarium.id,
        authorId: user.id,
        category: 'product' as const,
        occurredAt: start.plus({ hours: index }),
        productName: `Product ${index}`,
      }))
    )

    const suggestions = await productSuggestions(client, user, vivarium)
    const names = suggestions.map(({ name }) => name)

    assert.lengthOf(names, 100)
    assert.equal(names[0], 'Product 104')
    assert.equal(names[99], 'Product 5')
  })

  test('LOG-29 a suggestion carries the dose and unit last used on this vivarium, the unit alone when dosed elsewhere, nothing when never dosed', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    await storeEntry(vivarium, user, 'product', '2026-01-10T08:00:00Z', {
      productName: 'Easy-Life Profito',
      dose: 4,
      doseUnit: 'drop',
    })
    await storeEntry(vivarium, user, 'product', '2026-01-11T08:00:00Z', {
      productName: 'Easy-Life Profito',
      dose: 5.5,
      doseUnit: 'ml',
    })
    await storeEntry(vivarium, user, 'product', '2026-01-12T08:00:00Z', {
      productName: 'easy-life profito',
    })
    /**
     * More recent, on another vivarium: the dose depends on the volume.
     */
    await storeEntry(other, user, 'product', '2026-01-13T08:00:00Z', {
      productName: 'Easy-Life Profito',
      dose: 20,
      doseUnit: 'l',
    })
    await storeEntry(other, user, 'product', '2026-01-09T08:00:00Z', {
      productName: 'JBL Ferropol',
      dose: 2,
      doseUnit: 'pump',
    })
    await storeEntry(vivarium, user, 'product', '2026-01-08T08:00:00Z', {
      productName: 'JBL Ferropol',
    })
    await storeEntry(vivarium, user, 'product', '2026-01-07T08:00:00Z', {
      productName: 'Seachem Prime',
    })

    assert.deepEqual(await productSuggestions(client, user, vivarium), [
      { name: 'Easy-Life Profito', dose: 5.5, doseUnit: 'ml' },
      { name: 'JBL Ferropol', dose: null, doseUnit: 'pump' },
      { name: 'Seachem Prime', dose: null, doseUnit: null },
    ])
    assert.deepEqual(await productSuggestions(client, user, other), [
      { name: 'Easy-Life Profito', dose: 20, doseUnit: 'l' },
      { name: 'JBL Ferropol', dose: 2, doseUnit: 'pump' },
      { name: 'Seachem Prime', dose: null, doseUnit: null },
    ])
  })

  test('LOG-41 the task suggestions are absent from the first render and loaded by a partial reload', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const tracked = await app.container.make(TrackedMeasureService)
    await tracked.add(vivarium, 'ph')
    await storeEntry(vivarium, user, 'maintenance', '2026-01-15T18:00:00Z', {
      task: 'Rinse the prefilter',
    })

    for (const [url, component] of formPages(vivarium)) {
      const first = await client.get(url).withInertia().loginAs(user)
      first.assertStatus(200)
      assert.notProperty(first.inertiaProps, 'taskSuggestions', url)
      assert.deepEqual(
        await reloadedProp(client, user, url, component, 'taskSuggestions'),
        ['Rinse the prefilter'],
        url
      )
    }
  })

  test('LOG-41 the task suggestions are the tasks entered on the vivariums the user sees, once each with their latest case, from the most recent, 100 at most', async ({
    client,
    assert,
  }) => {
    const { user, neighbour, own, shared, archived, hidden, left } = await vivariumsAround()
    await storeEntry(own, user, 'maintenance', '2026-01-10T08:00:00Z', {
      task: 'Rinse the prefilter',
    })
    await storeEntry(shared, neighbour, 'maintenance', '2026-01-12T08:00:00Z', {
      task: 'RINSE THE PREFILTER',
    })
    await storeEntry(shared, neighbour, 'maintenance', '2026-01-11T08:00:00Z', {
      task: 'Clean the glass',
    })
    await storeEntry(archived, user, 'maintenance', '2026-01-13T08:00:00Z', {
      task: 'Replace the lamp',
    })
    await storeEntry(hidden, neighbour, 'maintenance', '2026-01-14T08:00:00Z', {
      task: 'Never seen',
    })
    await storeEntry(left, user, 'maintenance', '2026-01-14T08:00:00Z', { task: 'Left behind' })

    assert.deepEqual(await taskSuggestions(client, user, own), [
      'Replace the lamp',
      'RINSE THE PREFILTER',
      'Clean the glass',
    ])

    const start = DateTime.fromISO('2026-02-01T08:00:00Z', { zone: 'utc' })
    await LogEntry.createMany(
      Array.from({ length: 100 }, (_, index) => ({
        vivariumId: own.id,
        authorId: user.id,
        category: 'maintenance' as const,
        occurredAt: start.plus({ hours: index }),
        task: `Task ${index}`,
      }))
    )
    const tasks = await taskSuggestions(client, user, own)
    assert.lengthOf(tasks, 100)
    assert.equal(tasks[0], 'Task 99')
    assert.equal(tasks[99], 'Task 0')
  })
})
