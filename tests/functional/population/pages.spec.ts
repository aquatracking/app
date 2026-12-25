import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import db from '@adonisjs/lucid/services/db'
import VivariumMember from '#models/vivarium_member'
import type { ApiClient } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { deleteEntry, postEntry, putEntry, reloadedProp, vivariumWithLog } from '#tests/helpers/log'
import { sidebarSections } from '#tests/helpers/vivariums'
import { plannedUrl, sendForm, storePlanned, storeTask, tasksUrl } from '#tests/helpers/routine'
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

test.group('Population: pages', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.teardown(() => unfreezeNow())

  test('POP-20 the population lists the fauna then the flora by displayed name, each with its number of current inhabitants, then the former inhabitants from the most recent departure', async ({
    client,
    assert,
  }) => {
    freezeNow('2026-02-01T12:00:00Z')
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
    assert.include(text, 'Fauna 2 Bottom')
    assert.include(text, 'Flora 1 Anubias')
    assert.isBelow(text.indexOf('Fauna'), text.indexOf('Flora'))
    assert.deepEqual(renderedItems(page, 'data-inhabitant'), [
      'Bottom Corydoras Since Jan 11 6',
      'Zebra danio Since Jan 10 3',
      'Anubias Since Jan 10 5',
      'Rasbora Left on Jan 14',
      'Guppy Left on Jan 12',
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
    freezeNow('2026-02-01T12:00:00Z')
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
    assert.include(text, 'Entries 51')
    const entries = renderedItems(page, 'data-entry')
    assert.lengthOf(entries, 50)
    assert.match(entries[0], /^Jan 3 10:00 AM Death · 1 .*50$/)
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

  test('POP-23 the sidebar has "Population" between Activity and the settings, for the owner, a member and on an archived vivarium, active on the page of an inhabitant', async ({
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
    assert.deepEqual(owner.slice(owner.indexOf('Activity'), owner.indexOf('Activity') + 3), [
      'Activity',
      'Population active',
      'Settings',
    ])
    const ofMember = await sections(member, populationUrl(vivarium))
    assert.deepEqual(
      ofMember.slice(ofMember.indexOf('Activity'), ofMember.indexOf('Activity') + 3),
      ['Activity', 'Population active', 'Settings']
    )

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

/**
 * The "Planned" section of the population and of the page of an
 * inhabitant (docs/features/17-population.md, "Prévu d'un habitant").
 */
test.group('Population: planned', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  /**
   * A local date ("YYYY-MM-DD") some days from today.
   */
  const inDays = (days: number) => DateTime.utc().plus({ days }).toISODate()!

  /**
   * Every month from today: a recurrence does not start in the past, and
   * its next due date is within a month.
   */
  const MONTHLY = {
    frequency: 'month',
    monthDay: 1,
    startsOn: DateTime.utc().toISODate()!,
  } as const

  /**
   * Neons with an arrival of 5 planned, a monthly count without
   * inhabitant, a planned water change, an ended count and corydoras
   * without anything planned.
   */
  async function tank() {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 12)
    const corydoras = await storeInhabitant(vivarium, { species: 'Corydoras' })
    await storeMovement(corydoras, '2026-01-10T18:00:00Z', 'arrival', 6)
    const arrival = await storePlanned(
      vivarium,
      {
        category: 'inhabitants',
        inhabitantId: neons.id,
        movement: 'arrival',
        quantity: 5,
        comment: 'Ordered from the shop',
      },
      inDays(40)
    )
    await storeTask(vivarium, { category: 'inhabitants', movement: 'census' }, MONTHLY)
    await storeTask(
      vivarium,
      { category: 'inhabitants', inhabitantId: corydoras.id, movement: 'census' },
      { frequency: 'day', startsOn: '2026-01-01', endsOn: '2026-01-05' }
    )
    await storePlanned(vivarium, { category: 'water_change', volumeLiters: 15 }, inDays(2))
    return { user, vivarium, neons, corydoras, arrival }
  }

  test('POP-40 the population shows the planned arrival and the count of its inhabitants, not the water change; the page of an inhabitant shows what names it, hidden when there is none', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, neons, corydoras } = await tank()
    await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: neons.id,
      movement: 'removal',
    })

    const population = await client.get(populationUrl(vivarium)).loginAs(user)
    population.assertStatus(200)
    assert.include(renderedPage(population), 'data-section="planned"')
    const lines = renderedItems(population, 'data-line')
    assert.lengthOf(lines, 3)
    assert.match(lines[0], /^Count .*Every month/)
    assert.match(lines[1], /^Arrival · Neon tetra · 5 .*Ordered from the shop/)
    assert.lengthOf(renderedPage(population).match(/<button[^>]*\sdata-done/g) ?? [], 3)
    assert.include(renderedPage(population), 'aria-label="Done: Arrival · Neon tetra · 5"')
    assert.match(lines[2], /^Removal · Neon tetra .*No date/)
    assert.notInclude(textOf(renderedPage(population)), 'Water change')

    const ofNeons = await client.get(populationUrl(vivarium, neons)).loginAs(user)
    ofNeons.assertStatus(200)
    const ofNeonsLines = renderedItems(ofNeons, 'data-line')
    assert.lengthOf(ofNeonsLines, 2)
    assert.match(ofNeonsLines[0], /^Arrival · Neon tetra · 5 /)
    assert.match(ofNeonsLines[1], /^Removal · Neon tetra .*No date/)

    const ofCorydoras = await client.get(populationUrl(vivarium, corydoras)).loginAs(user)
    ofCorydoras.assertStatus(200)
    assert.notInclude(renderedPage(ofCorydoras), 'data-section="planned"')
    assert.notInclude(textOf(renderedPage(ofCorydoras)), 'Planned')
  })

  test('POP-40 the lines of "Planned" show their date, with its lateness only when overdue, "Today" for today and "No date" without date', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 12)
    for (const [movement, dueOn] of [
      ['removal', inDays(-3)],
      ['death', inDays(0)],
      ['arrival', inDays(5)],
      ['birth', undefined],
    ] as const) {
      await storePlanned(
        vivarium,
        { category: 'inhabitants', inhabitantId: neons.id, movement },
        dueOn
      )
    }

    const lines = renderedItems(
      await client.get(populationUrl(vivarium)).loginAs(user),
      'data-line'
    )

    const day = (days: number) =>
      new Intl.DateTimeFormat('en', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).format(new Date(`${inDays(days)}T00:00:00Z`))
    assert.deepEqual(lines, [
      `Removal · Neon tetra ${day(-3)} 3 d overdue 3 days overdue`,
      'Death · Neon tetra Today',
      `Arrival · Neon tetra ${day(5)}`,
      'Birth · Neon tetra No date',
    ])
  })

  test('POP-41 "Done" on the planned arrival goes back to the page it was opened from with the updated number; an archived vivarium has neither "Done" nor menu; the queries do not depend on the number of lines', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, neons, arrival } = await tank()

    const fromNeons = await postEntry(
      client,
      user,
      vivarium,
      { ...movementForm(neons, 'arrival', 5), plannedEntryId: arrival.id },
      { from: 'inhabitant', inhabitant: neons.id }
    )
    fromNeons.assertHeader('location', populationUrl(vivarium, neons))
    assert.isNull(await PlannedEntry.find(arrival.id))
    assert.deepEqual(await movementsOf(neons), [
      '2026-01-10T18:00:00Z arrival 12',
      '2026-01-20T18:00:00Z arrival 5',
    ])
    const page = await client.get(populationUrl(vivarium, neons)).loginAs(user)
    assert.include(renderedItems(page, 'data-count', 'span'), '17')
    assert.notInclude(renderedPage(page), 'data-section="planned"')

    const again = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: neons.id,
      movement: 'arrival',
      quantity: 3,
    })
    const fromPopulation = await postEntry(
      client,
      user,
      vivarium,
      { ...movementForm(neons, 'arrival', 3, '2026-01-21T18:00'), plannedEntryId: again.id },
      { from: 'population' }
    )
    fromPopulation.assertHeader('location', populationUrl(vivarium))
    const { inhabitants } = await populationProps(client, user, vivarium)
    assert.equal(inhabitants.find(({ id }) => id === neons.id)!.count, 20)

    const dropped = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: neons.id,
      movement: 'death',
    })
    const drop = await sendForm(
      client,
      user,
      'delete',
      `${plannedUrl(vivarium, dropped)}?from=inhabitant&inhabitant=${neons.id}`
    )
    drop.assertHeader('location', populationUrl(vivarium, neons))
    const count = await RecurringTask.query()
      .where('vivarium_id', vivarium.id)
      .whereNull('inhabitant_id')
      .firstOrFail()
    const edited = await sendForm(
      client,
      user,
      'put',
      `${tasksUrl(vivarium, count)}?from=population`,
      { category: 'inhabitants', movement: 'census', interval: 1, ...MONTHLY }
    )
    edited.assertHeader('location', populationUrl(vivarium))

    await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: neons.id,
      movement: 'removal',
    })
    await storePlanned(
      vivarium,
      { category: 'inhabitants', inhabitantId: neons.id, movement: 'removal', quantity: 1 },
      inDays(-2)
    )
    const urls = [populationUrl(vivarium), populationUrl(vivarium, neons)]
    for (const url of urls) {
      const active = await client.get(url).loginAs(user)
      assert.include(renderedPage(active), 'data-mark', url)
    }
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()
    for (const url of urls) {
      const archived = await client.get(url).loginAs(user)
      const html = renderedPage(archived)
      assert.include(html, 'data-section="planned"')
      assert.notInclude(html, 'data-done')
      assert.notInclude(html, 'data-mark')
      assert.notInclude(html, 'Actions of')
    }
  })

  test('POP-41 the population runs the same number of queries with 1 and 10 tasks or planned entries', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const plan = (index: number) =>
      Promise.all([
        storeTask(
          vivarium,
          { category: 'inhabitants', inhabitantId: neons.id, movement: 'census' },
          { ...MONTHLY, monthDay: index + 1 }
        ),
        storePlanned(
          vivarium,
          {
            category: 'inhabitants',
            inhabitantId: neons.id,
            movement: 'arrival',
            quantity: index + 1,
          },
          inDays(index + 1)
        ),
      ])
    await plan(0)
    const population = populationUrl(vivarium)
    const page = populationUrl(vivarium, neons)
    /**
     * The first request also records the last activity of the user.
     */
    await countQueries(client, user, population)
    const populationWithOne = await countQueries(client, user, population)
    const pageWithOne = await countQueries(client, user, page)

    for (let index = 1; index < 10; index++) {
      await plan(index)
    }

    assert.equal(await countQueries(client, user, population), populationWithOne)
    assert.equal(await countQueries(client, user, page), pageWithOne)
    const props = await populationProps(client, user, vivarium)
    assert.lengthOf((props as unknown as { planned: unknown[] }).planned, 20)
  })
})
