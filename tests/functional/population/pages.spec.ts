import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import LogEntry from '#models/log_entry'
import db from '@adonisjs/lucid/services/db'
import VivariumMember from '#models/vivarium_member'
import type { ApiClient } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { deleteEntry, postEntry, putEntry, reloadedProp, vivariumWithLog } from '#tests/helpers/log'
import {
  inhabitantProps,
  movementForm,
  movementsOf,
  populationProps,
  populationUrl,
  renderedItems,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * The page "Population" and the page of an inhabitant
 * (docs/features/17-population.md).
 */

/**
 * Number of queries of a page for the user.
 */
async function countQueries(client: ApiClient, user: User, url: string) {
  let queries = 0
  const count = () => queries++
  db.connection().getWriteClient().on('query', count)
  await client.get(url).withInertia().loginAs(user)
  db.connection().getWriteClient().off('query', count)
  return queries
}

/**
 * Links of the sections of the sidebar of a page rendered by the server
 * (SSR): "<label>", with " active" for the current one.
 */
function sidebarSections(html: string, vivarium: Vivarium) {
  const sidebar = html.split('<main')[0]
  return [...sidebar.matchAll(/<a([^>]*)>([\s\S]*?)<\/a>/g)]
    .filter(([, attributes]) => attributes.includes(`href="/vivariums/${vivarium.id}`))
    .map(
      ([, attributes, label]) =>
        `${textOf(label)}${/aria-current="page"/.test(attributes) ? ' active' : ''}`
    )
}

test.group('Population: pages', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('POP-20 the population lists the fauna then the flora by displayed name, with their number, then the former inhabitants from the most recent departure', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const zebra = await storeInhabitant(vivarium, { species: 'Zebra danio' })
    await storeMovement(zebra, '2026-01-10T18:00:00Z', 'arrival', 3)
    const corydoras = await storeInhabitant(vivarium, { species: 'Corydoras', name: 'Bottom' })
    await storeMovement(corydoras, '2026-01-11T18:00:00Z', 'arrival', 6)
    const anubias = await storeInhabitant(vivarium, { species: 'Anubias', kind: 'flora' })
    await storeMovement(anubias, '2026-01-10T18:00:00Z', 'arrival', 5)
    const guppy = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppy, '2026-01-10T18:00:00Z', 'arrival', 5)
    await storeMovement(guppy, '2026-01-12T18:00:00Z', 'removal')
    const rasbora = await storeInhabitant(vivarium, { species: 'Rasbora' })
    await storeMovement(rasbora, '2026-01-10T18:00:00Z', 'arrival', 8)
    await storeMovement(rasbora, '2026-01-14T18:00:00Z', 'death', 8)
    await storeInhabitant(vivarium, { species: 'Apistogramma' })

    const page = await client.get(populationUrl(vivarium)).loginAs(user)

    const text = textOf(renderedPage(page))
    assert.include(text, 'Population 3 inhabitants')
    assert.isBelow(text.indexOf('Fauna'), text.indexOf('Flora'))
    assert.deepEqual(renderedItems(page, 'data-inhabitant'), [
      'Bottom Corydoras 6 Since January 11, 2026',
      'Zebra danio 3 Since January 10, 2026',
      'Anubias 5 Since January 10, 2026',
      'Rasbora Left on January 14, 2026',
      'Guppy Left on January 12, 2026',
      'Apistogramma No entries',
    ])
    assert.include(text, 'Former inhabitants (3)')
    assert.notMatch(renderedPage(page), /<details[^>]*\sopen/)
  })

  test('POP-21 without inhabitant, the page explains the population with "New inhabitant"; with only former inhabitants, "No inhabitants for now" and their section open', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    const empty = await client.get(populationUrl(vivarium)).loginAs(user)
    const emptyText = textOf(renderedPage(empty))
    assert.include(emptyText, 'No inhabitants')
    assert.include(emptyText, 'one inhabitant per species, or an individual you name')
    assert.include(renderedPage(empty), 'data-empty-action')
    assert.include(emptyText, 'New inhabitant')

    const guppy = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppy, '2026-01-10T18:00:00Z', 'arrival', 5)
    await storeMovement(guppy, '2026-01-12T18:00:00Z', 'removal')
    const former = await client.get(populationUrl(vivarium)).loginAs(user)
    assert.include(textOf(renderedPage(former)), 'No inhabitants for now')
    assert.notInclude(renderedPage(former), 'data-empty-action')
    assert.match(renderedPage(former), /<details[^>]*\sopen/)
  })

  test('POP-22 the page of an inhabitant shows its number and its entries from the most recent, 50 per page, each with the number after it; a page past the last goes to the last', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const start = DateTime.fromISO('2026-01-01T08:00:00Z', { zone: 'utc' })
    await storeMovement(inhabitant, start.toISO()!, 'arrival', 100)
    for (let hour = 1; hour <= 50; hour++) {
      await storeMovement(inhabitant, start.plus({ hours: hour }).toISO()!, 'death', 1)
    }

    const page = await client.get(populationUrl(vivarium, inhabitant)).loginAs(user)
    const text = textOf(renderedPage(page))
    assert.include(text, 'Neon tetra')
    assert.include(text, '50 individuals')
    const entries = renderedItems(page, 'data-entry')
    assert.lengthOf(entries, 50)
    assert.match(entries[0], /^Jan 3, 2026 10:00 AM Death · 1 .*50$/)
    assert.match(entries[49], /Death · 1 .*99$/)

    const second = await inhabitantProps(client, user, vivarium, inhabitant, { page: 2 })
    assert.deepEqual(
      second.entries.map(({ movement, countAfter }) => `${movement} ${countAfter}`),
      ['arrival 100']
    )
    const beyond = await client
      .get(populationUrl(vivarium, inhabitant))
      .qs({ page: 5 })
      .withInertia()
      .loginAs(user)
      .redirects(0)
    beyond.assertHeader('location', `${populationUrl(vivarium, inhabitant)}?page=2`)
  })

  test('POP-22 an entry created, edited or deleted from the page of an inhabitant goes back to it, on the same page', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const arrival = await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 12)
    const from = { from: 'inhabitant', inhabitant: inhabitant.id }
    const back = populationUrl(vivarium, inhabitant)

    const created = await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'death', 1),
      from
    )
    const edited = await putEntry(
      client,
      user,
      vivarium,
      arrival.id,
      movementForm(inhabitant, 'arrival', 13, '2026-01-10T18:00'),
      { ...from, page: 2 }
    )
    const death = await LogEntry.query().where('movement', 'death').firstOrFail()
    const deleted = await deleteEntry(client, user, vivarium, death.id, { ...from, page: 2 })
    const elsewhere = await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'arrival', 1),
      { from: 'inhabitant', inhabitant: 'https://example.com' }
    )

    created.assertHeader('location', back)
    edited.assertHeader('location', `${back}?page=2`)
    deleted.assertHeader('location', `${back}?page=2`)
    elsewhere.assertHeader('location', `/vivariums/${vivarium.id}`)
    assert.deepEqual(await movementsOf(inhabitant), [
      '2026-01-10T18:00:00Z arrival 13',
      '2026-01-20T18:00:00Z arrival 1',
    ])
  })

  test('POP-23 the sidebar has "Population" between the log and the tracked parameters, for the owner, a member and on an archived vivarium, active on the page of an inhabitant', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const sections = async (viewer: User, url: string) =>
      sidebarSections(renderedPage(await client.get(url).loginAs(viewer)), vivarium)

    const owner = await sections(user, populationUrl(vivarium, inhabitant))
    assert.deepEqual(owner.slice(owner.indexOf('Log'), owner.indexOf('Log') + 3), [
      'Log',
      'Population active',
      'Tracked parameters',
    ])
    const ofMember = await sections(member, populationUrl(vivarium))
    assert.deepEqual(ofMember.slice(ofMember.indexOf('Log'), ofMember.indexOf('Log') + 2), [
      'Log',
      'Population active',
    ])

    vivarium.archivedAt = DateTime.now()
    await vivarium.save()
    assert.include(await sections(user, `/vivariums/${vivarium.id}`), 'Population')
  })

  test('POP-24 the species suggestions come by partial reload, from the vivariums the user sees, archived included, without duplicates of case, 100 at most', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: archived } = await vivariumWithLog({}, user)
    archived.archivedAt = DateTime.now()
    await archived.save()
    const { user: friend, vivarium: shared } = await vivariumWithLog()
    await VivariumMember.create({ vivariumId: shared.id, userId: user.id })
    const { vivarium: unseen } = await vivariumWithLog({}, friend)
    const { vivarium: left } = await vivariumWithLog({}, friend)
    const membership = await VivariumMember.create({ vivariumId: left.id, userId: user.id })
    await storeInhabitant(unseen, { species: 'Unseen' })
    await storeInhabitant(left, { species: 'Left' })
    await membership.delete()

    await storeInhabitant(archived, { species: 'neon tetra', scientificName: 'Old name' })
    await storeInhabitant(shared, { species: 'Anubias', kind: 'flora' })
    await storeInhabitant(vivarium, {
      species: 'Neon Tetra',
      scientificName: 'Paracheirodon innesi',
      name: 'Top',
    })

    const first = await populationProps(client, user, vivarium)
    assert.notProperty(first, 'speciesSuggestions')
    const reload = () =>
      reloadedProp<{ species: string; scientificName: string | null; kind: string }[]>(
        client,
        user,
        populationUrl(vivarium),
        'inhabitants/index',
        'speciesSuggestions'
      )
    assert.deepEqual(await reload(), [
      { species: 'Neon Tetra', scientificName: 'Paracheirodon innesi', kind: 'fauna' },
      { species: 'Anubias', scientificName: null, kind: 'flora' },
    ])

    for (let index = 0; index < 101; index++) {
      await storeInhabitant(archived, { species: `Species ${index}` })
    }
    assert.lengthOf(await reload(), 100)
  })

  test('POP-31 the population runs the same number of queries with 1 and 10 inhabitants, the page of an inhabitant with 1 and 100 entries', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const first = await storeInhabitant(vivarium, { species: 'Species 0' })
    await storeMovement(first, '2026-01-10T18:00:00Z', 'arrival', 200)
    const population = populationUrl(vivarium)
    const page = populationUrl(vivarium, first)
    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(client, user, population)
    const populationWithOne = await countQueries(client, user, population)
    const pageWithOne = await countQueries(client, user, page)

    for (let index = 1; index < 10; index++) {
      const inhabitant = await storeInhabitant(vivarium, { species: `Species ${index}` })
      await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', index)
    }
    const start = DateTime.fromISO('2026-01-11T00:00:00Z', { zone: 'utc' })
    for (let minute = 1; minute < 100; minute++) {
      await storeMovement(first, start.plus({ minutes: minute }).toISO()!, 'death', 1)
    }

    assert.equal(await countQueries(client, user, population), populationWithOne)
    assert.equal(await countQueries(client, user, page), pageWithOne)
    const { entries } = await inhabitantProps(client, user, vivarium, first)
    assert.lengthOf(entries, 50)
  })
})
