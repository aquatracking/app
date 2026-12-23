import { test } from '@japa/runner'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import type { ApiClient } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { vivariumTracking } from '#tests/helpers/measures'
import { fieldErrors, renderedPage } from '#tests/helpers/responses'
import {
  logEntries,
  postEntry,
  reloadedProp,
  putEntry,
  storeEntry,
  terrarium,
  vivariumWithLog,
} from '#tests/helpers/log'
import {
  activityPage,
  activityProps,
  activityUrl,
  itemsOf,
  renderedEntries,
} from '#tests/helpers/activity'
import {
  type InhabitantProps,
  movementForm,
  movementsOf,
  populationUrl,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * The category "inhabitants" of the log (docs/features/17-population.md,
 * "Ajouts à la feature 13").
 */

/**
 * Whether a write of the database is refused, in a transaction rolled
 * back either way.
 */
async function refusedByDatabase(write: (trx: typeof db) => Promise<unknown>) {
  const trx = await db.transaction()
  try {
    await write(trx as unknown as typeof db)
    return false
  } catch {
    return true
  } finally {
    await trx.rollback()
  }
}

test.group('Population: log', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('POP-25 an "inhabitants" entry without inhabitant or movement, or with an inhabitant of another vivarium or deleted, is refused on its field', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const foreign = await storeInhabitant(other, { species: 'Guppy' })
    const deleted = await storeInhabitant(vivarium, { species: 'Gone' })
    await deleted.delete()
    const notFound = 'Choose an inhabitant of this tank: this one no longer exists.'

    const withoutInhabitant = await postEntry(client, user, vivarium, {
      ...movementForm(inhabitant, 'arrival', 2),
      inhabitantId: null,
    })
    const withoutMovement = await postEntry(client, user, vivarium, {
      ...movementForm(inhabitant, 'arrival', 2),
      movement: null,
    })
    const ofOther = await postEntry(client, user, vivarium, movementForm(foreign, 'arrival', 2))
    const ofDeleted = await postEntry(client, user, vivarium, movementForm(deleted, 'arrival', 2))

    assert.deepEqual(fieldErrors(withoutInhabitant, 'inhabitantId'), ['This field is required'])
    assert.deepEqual(fieldErrors(withoutMovement, 'movement'), ['This field is required'])
    assert.deepEqual(fieldErrors(ofOther, 'inhabitantId'), [notFound])
    assert.deepEqual(fieldErrors(ofDeleted, 'inhabitantId'), [notFound])
    for (const response of [ofOther, ofDeleted]) {
      response.assertStatus(302)
    }
    assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 0)
  })

  test('POP-25 the database refuses an entry whose inhabitant is of another vivarium, and a movement or a number outside an "inhabitants" entry', async ({
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const foreign = await storeInhabitant(other, { species: 'Guppy' })
    const row = {
      id: '01a26e9e-0000-7000-8000-000000000001',
      vivarium_id: vivarium.id,
      occurred_at: new Date('2026-01-15T18:00:00Z'),
      created_at: new Date(),
      updated_at: new Date(),
    }

    assert.isTrue(
      await refusedByDatabase((trx) =>
        trx.table('log_entries').insert({
          ...row,
          category: 'inhabitants',
          inhabitant_id: foreign.id,
          movement: 'arrival',
          quantity: 2,
        })
      )
    )
    assert.isTrue(
      await refusedByDatabase((trx) =>
        trx.table('log_entries').insert({ ...row, category: 'pruning', movement: 'arrival' })
      )
    )
    assert.isTrue(
      await refusedByDatabase((trx) =>
        trx.table('log_entries').insert({ ...row, category: 'pruning', quantity: 2 })
      )
    )
    assert.isFalse(
      await refusedByDatabase((trx) =>
        trx.table('log_entries').insert({ ...row, category: 'pruning' })
      )
    )
  })

  test('POP-26 a death or a birth of a counted inhabitant without number, a count without number and a number of 2.5 are refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 12)

    for (const [movement, quantity] of [
      ['death', null],
      ['birth', null],
      ['census', null],
      ['arrival', '2.5'],
      ['death', '2,5'],
    ] as const) {
      const response = await postEntry(
        client,
        user,
        vivarium,
        movementForm(inhabitant, movement, quantity)
      )
      assert.isNotEmpty(fieldErrors(response, 'quantity'), `${movement} ${quantity}`)
    }
    assert.lengthOf(await movementsOf(inhabitant), 1)
  })

  test('POP-27 an "inhabitants" entry does not change category, nor another become one, nor an entry change inhabitant', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const other = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(other, '2026-01-01T18:00:00Z', 'arrival', 5)
    const arrival = await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 12)
    const note = await storeEntry(vivarium, user, 'note', '2026-01-11T18:00:00Z', {
      comment: 'Cloudy',
    })

    const toNote = await putEntry(client, user, vivarium, arrival.id, {
      category: 'note',
      occurredAt: '2026-01-10T18:00',
      comment: 'Changed',
    })
    const toInhabitants = await putEntry(
      client,
      user,
      vivarium,
      note.id,
      movementForm(inhabitant, 'arrival', 2, '2026-01-11T18:00')
    )
    const toOther = await putEntry(
      client,
      user,
      vivarium,
      arrival.id,
      movementForm(other, 'arrival', 12, '2026-01-10T18:00')
    )

    const categoryMessage =
      'An “Inhabitants” entry does not change category, nor does another entry change to “Inhabitants”'
    assert.deepEqual(fieldErrors(toNote, 'category'), [categoryMessage])
    assert.deepEqual(fieldErrors(toInhabitants, 'category'), [categoryMessage])
    assert.deepEqual(fieldErrors(toOther, 'inhabitantId'), [
      'The inhabitant of an entry does not change: delete it and enter it again',
    ])
    await arrival.refresh()
    await note.refresh()
    assert.include(arrival.serialize(), {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      quantity: 12,
    })
    assert.include(note.serialize(), { category: 'note', comment: 'Cloudy', inhabitantId: null })
  })

  test('POP-28 the log shows "Arrival · Neon tetra · 12" with a link to the inhabitant, and the filter "inhabitants" returns only these entries, on every kind of vivarium', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 12)
    await storeEntry(vivarium, user, 'pruning', '2026-01-11T18:00:00Z')
    const { vivarium: dry } = await terrarium(user)
    const gecko = await storeInhabitant(dry, { species: 'Gecko', name: 'Rex' })
    await storeMovement(gecko, '2026-01-10T18:00:00Z', 'arrival', 1)
    await storeEntry(dry, user, 'note', '2026-01-11T18:00:00Z', { comment: 'Shedding' })

    const [, arrival] = await logEntries(client, user, vivarium)
    assert.deepInclude(arrival, {
      movement: 'arrival',
      quantity: 12,
      inhabitant: { id: inhabitant.id, displayName: 'Neon tetra' },
    })
    const page = await activityPage(client, user, vivarium)
    assert.include(renderedEntries(page)[1], 'Arrival · Neon tetra · 12')
    assert.match(
      renderedPage(page),
      new RegExp(`<a[^>]*href="${populationUrl(vivarium, inhabitant)}"[^>]*>Neon tetra</a>`)
    )

    for (const [tank, expected] of [
      [vivarium, inhabitant.id],
      [dry, gecko.id],
    ] as const) {
      const { days, categories } = await activityProps(client, user, tank, {
        category: 'inhabitants',
      })
      assert.deepEqual(
        itemsOf(days, 'entry').map(({ inhabitantId }) => inhabitantId),
        [expected]
      )
      assert.include(
        categories!.map(({ code }) => code),
        'inhabitants'
      )
    }
  })

  test('POP-29 the pages with the form of an entry receive the inhabitants of the vivarium, current then former, with their number', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const guppy = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppy, '2026-01-10T18:00:00Z', 'arrival', 2)
    await storeMovement(guppy, '2026-01-11T18:00:00Z', 'death', 2)
    const zebra = await storeInhabitant(vivarium, { species: 'Zebra danio' })
    await storeMovement(zebra, '2026-01-10T18:00:00Z', 'arrival', 3)
    const anubias = await storeInhabitant(vivarium, { species: 'Anubias', kind: 'flora' })
    await storeMovement(anubias, '2026-01-10T18:00:00Z', 'arrival', 5)
    const { vivarium: other } = await vivariumWithLog({}, user)
    await storeInhabitant(other, { species: 'Elsewhere' })

    for (const [url, component] of [
      [`/vivariums/${vivarium.id}`, 'vivariums/show'],
      [`/vivariums/${vivarium.id}/charts/ph`, 'charts/show'],
      [activityUrl(vivarium), 'activity/index'],
      [`/vivariums/${vivarium.id}/todo`, 'todo/index'],
      [populationUrl(vivarium, zebra), 'inhabitants/show'],
      [`/agenda?vivarium=${vivarium.id}`, 'agenda/index'],
    ]) {
      const rendered = await client.get(url).loginAs(user)
      rendered.assertStatus(200)
      const options = await reloadedProp<InhabitantProps[]>(
        client,
        user,
        url,
        component,
        'inhabitantOptions'
      )
      assert.deepEqual(
        options.map(
          ({ displayName, count, former }) => `${displayName} ${count}${former ? ' former' : ''}`
        ),
        ['Anubias 5', 'Zebra danio 3', 'Guppy 0 former'],
        url
      )
    }
  })

  test('POP-29 the global agenda makes the same number of queries with 1 and 10 vivariums, and with 1 and 10 inhabitants per vivarium', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivariums: Vivarium[] = []
    const options = (viewer: User, api: ApiClient) =>
      reloadedProp<unknown[]>(
        api,
        viewer,
        `/agenda?vivarium=${vivariums[0].id}`,
        'agenda/index',
        'inhabitantOptions'
      )
    const countQueries = async (viewer: User, api: ApiClient) => {
      let queries = 0
      const count = () => queries++
      db.connection().getWriteClient().on('query', count)
      await api.get('/agenda').withInertia().loginAs(viewer)
      await options(viewer, api)
      db.connection().getWriteClient().off('query', count)
      return queries
    }
    const populate = async (tank: Vivarium, from: number, to: number) => {
      for (let index = from; index < to; index++) {
        const inhabitant = await storeInhabitant(tank, { species: `Species ${index}` })
        await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', index + 1)
      }
    }
    const { vivarium } = await vivariumWithLog({}, user)
    vivariums.push(vivarium)
    await populate(vivarium, 0, 1)

    await countQueries(user, client)
    const withOne = await countQueries(user, client)

    for (let index = 0; index < 9; index++) {
      const { vivarium: added } = await vivariumWithLog({}, user)
      vivariums.push(added)
      await populate(added, 0, 1)
    }
    assert.equal(await countQueries(user, client), withOne)

    for (const tank of vivariums) {
      await populate(tank, 1, 10)
    }
    assert.equal(await countQueries(user, client), withOne)
    assert.lengthOf(await options(user, client), 10)
  })
})
