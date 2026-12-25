import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { ApiClient } from '@japa/api-client'
import { vivariumWithLog } from '#tests/helpers/log'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { UserFactory } from '#database/factories/user_factory'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { storePlanned } from '#tests/helpers/routine'
import { countQueries } from '#tests/helpers/schedule'
import i18nManager from '@adonisjs/i18n/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import {
  inhabitantProps,
  populationProps,
  populationUrl,
  renderedItems,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * The population page and the page of an inhabitant after the redesign
 * (docs/features/19-interface-redesign.md, "Population" and "Page d'un
 * habitant"): what the server computes from the entries, then the pages
 * it renders (SSR).
 */

/**
 * Totals without any entry: those of a summary are given on top.
 */
const NO_TOTALS = {
  presentAtStart: null,
  arrived: null,
  born: null,
  died: null,
  removed: null,
  censusDifference: null,
  lastCensusAt: null,
}

/**
 * The only current inhabitant of the population page.
 */
async function registered(client: ApiClient, user: User, vivarium: Vivarium) {
  const { inhabitants } = await populationProps(client, user, vivarium)
  return inhabitants[0]
}

async function lastChangeOf(client: ApiClient, user: User, vivarium: Vivarium) {
  const { lastChange } = await registered(client, user, vivarium)
  return lastChange
}

test.group('Interface: population', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('UIX-30 an inhabitant has the last change of its number: none with one entry, a signed difference, then a count, even without difference', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const change = () => lastChangeOf(client, user, vivarium)

    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 12)
    assert.isNull(await change())

    await storeMovement(neons, '2026-01-15T18:00:00Z', 'death', 2)
    const { count, lastChange } = await registered(client, user, vivarium)
    assert.equal(count, 10)
    assert.deepEqual(lastChange, { occurredAt: '2026-01-15T18:00:00Z', difference: -2 })

    await storeMovement(neons, '2026-01-16T18:00:00Z', 'census', 10)
    assert.deepEqual(await change(), {
      occurredAt: '2026-01-16T18:00:00Z',
      difference: null,
    })

    await storeMovement(neons, '2026-01-17T18:00:00Z', 'birth', 3)
    assert.deepEqual(await change(), {
      occurredAt: '2026-01-17T18:00:00Z',
      difference: 3,
    })
  })

  test('UIX-30 a birth or a death without number is not a change, "Already present" neither', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const shrimps = await storeInhabitant(vivarium, { species: 'Shrimp', counted: false })
    await storeMovement(shrimps, '2026-01-10T18:00:00Z', 'census', 20)
    await storeMovement(shrimps, '2026-01-11T18:00:00Z', 'birth')
    assert.isNull(await lastChangeOf(client, user, vivarium))

    await storeMovement(shrimps, '2026-01-12T18:00:00Z', 'arrival', 5)
    await storeMovement(shrimps, '2026-01-13T18:00:00Z', 'death')
    assert.deepEqual(await lastChangeOf(client, user, vivarium), {
      occurredAt: '2026-01-12T18:00:00Z',
      difference: 5,
    })
  })

  test('UIX-30 the texts of the last change say its days in fr and in en', ({ assert }) => {
    const texts = (locale: string) => {
      const i18n = i18nManager.locale(locale)
      return [
        i18n.t('population.last_change.when', { change: '−2', days: 5 }),
        i18n.t('population.last_change.when', {
          change: i18n.t('population.last_change.counted'),
          days: 0,
        }),
      ]
    }
    assert.deepEqual(texts('fr'), [`−2 il\u00a0y\u00a0a\u00a05\u00a0j`, "compté aujourd'hui"])
    assert.deepEqual(texts('en'), [`−2 5\u00a0d\u00a0ago`, 'counted today'])
  })

  test('UIX-31 the points of the sparkline are the numbers after each entry, in order; none with a single entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 12)
    const { points: none } = await registered(client, user, vivarium)
    assert.deepEqual(none, [])

    /**
     * Stored out of order, the last two at the same instant.
     */
    await storeMovement(neons, '2026-01-20T18:00:00Z', 'census', 8)
    await storeMovement(neons, '2026-01-20T18:00:00Z', 'arrival', 4)
    await storeMovement(neons, '2026-01-15T18:00:00Z', 'removal')
    const alone = await storeInhabitant(vivarium, { species: 'Zebra danio' })
    await storeMovement(alone, '2026-01-12T18:00:00Z', 'arrival', 3)

    const { inhabitants } = await populationProps(client, user, vivarium)
    assert.deepEqual(
      inhabitants.map(({ points }) => points),
      [
        [
          { occurredAt: '2026-01-10T18:00:00Z', count: 12 },
          { occurredAt: '2026-01-15T18:00:00Z', count: 0 },
          { occurredAt: '2026-01-20T18:00:00Z', count: 8 },
          { occurredAt: '2026-01-20T18:00:00Z', count: 12 },
        ],
        [],
      ]
    )
  })

  test('UIX-32 the summary of an inhabitant has its arrivals, births, deaths and count differences, without what is 0', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const guppies = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppies, '2026-01-10T18:00:00Z', 'arrival', 10)
    await storeMovement(guppies, '2026-01-11T18:00:00Z', 'birth', 5)
    await storeMovement(guppies, '2026-01-12T18:00:00Z', 'death', 2)
    await storeMovement(guppies, '2026-01-13T18:00:00Z', 'census', 12)

    const page = await inhabitantProps(client, user, vivarium, guppies)
    assert.deepEqual(page.summary, {
      ...NO_TOTALS,
      arrived: 10,
      born: 5,
      died: 2,
      censusDifference: -1,
      lastCensusAt: '2026-01-13T18:00:00Z',
    })
    assert.deepEqual(
      page.evolution.map(({ movement, count, difference }) => [movement, count, difference]),
      [
        ['arrival', 10, null],
        ['birth', 15, 5],
        ['death', 13, -2],
        ['census', 12, -1],
      ]
    )
  })

  test('UIX-32 a first count is what was present at the start, neither a difference nor the last count', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'census', 12)
    await storeMovement(neons, '2026-01-11T18:00:00Z', 'death', 2)

    const { summary } = await inhabitantProps(client, user, vivarium, neons)
    assert.deepEqual(summary, { ...NO_TOTALS, presentAtStart: 12, died: 2 })
  })

  test('UIX-32 a removal of all counts for what it removed, and the curve of a former inhabitant ends at its departure', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const guppies = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppies, '2026-01-10T18:00:00Z', 'arrival', 5)
    await storeMovement(guppies, '2026-01-12T18:00:00Z', 'removal')
    await storeMovement(guppies, '2026-01-20T18:00:00Z', 'census', 0)

    const page = await inhabitantProps(client, user, vivarium, guppies)
    assert.deepEqual(page.summary, {
      ...NO_TOTALS,
      arrived: 5,
      removed: 5,
      lastCensusAt: '2026-01-20T18:00:00Z',
    })
    assert.equal(page.inhabitant.departedAt, '2026-01-12T18:00:00Z')
    assert.deepEqual(page.evolution, [
      { occurredAt: '2026-01-10T18:00:00Z', count: 5, movement: 'arrival', difference: null },
      { occurredAt: '2026-01-12T18:00:00Z', count: 0, movement: 'removal', difference: -5 },
    ])
  })

  test('UIX-32 an inhabitant that is not counted has no count difference; one that never had individuals has neither summary nor curve', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const shrimps = await storeInhabitant(vivarium, { species: 'Shrimp', counted: false })
    await storeMovement(shrimps, '2026-01-10T18:00:00Z', 'arrival', 20)
    await storeMovement(shrimps, '2026-01-11T18:00:00Z', 'birth')
    await storeMovement(shrimps, '2026-01-12T18:00:00Z', 'census', 40)
    const colony = await inhabitantProps(client, user, vivarium, shrimps)
    assert.deepEqual(colony.summary, {
      ...NO_TOTALS,
      arrived: 20,
      lastCensusAt: '2026-01-12T18:00:00Z',
    })
    assert.deepEqual(
      colony.evolution.map(({ count, difference }) => [count, difference]),
      [
        [20, null],
        [20, null],
        [40, null],
      ]
    )

    const absent = await storeInhabitant(vivarium, { species: 'Snail' })
    await storeMovement(absent, '2026-01-10T18:00:00Z', 'census', 0)
    const { summary } = await inhabitantProps(client, user, vivarium, absent)
    assert.isNull(summary)
    await storeMovement(absent, '2026-01-11T18:00:00Z', 'census', 0)
    const { evolution } = await inhabitantProps(client, user, vivarium, absent)
    assert.isEmpty(evolution)
  })

  test('UIX-33 with 60 entries, the summary and the curve are those of the 60 on both pages', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 100)
    const start = DateTime.fromISO('2026-01-11T00:00:00Z', { zone: 'utc' })
    for (let minute = 1; minute < 60; minute++) {
      await storeMovement(neons, start.plus({ minutes: minute }).toISO()!, 'death', 1)
    }

    for (const [page, shown] of [
      [1, 50],
      [2, 10],
    ]) {
      const props = await inhabitantProps(client, user, vivarium, neons, { page })
      assert.lengthOf(props.entries, shown)
      assert.deepEqual(props.pagination, { currentPage: page, lastPage: 2, total: 60 })
      assert.deepEqual(props.summary, { ...NO_TOTALS, arrived: 100, died: 59 })
      assert.deepEqual(
        props.evolution.map(({ count }) => count),
        Array.from({ length: 60 }, (_, index) => 100 - index)
      )
    }
  })

  test('UIX-34 a planned inhabitant has neither summary nor curve, and is not among the current ones', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const cardinals = await storeInhabitant(vivarium, { species: 'Cardinal tetra' })
    await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: cardinals.id,
      movement: 'arrival',
      quantity: 10,
    })

    const page = await inhabitantProps(client, user, vivarium, cardinals)
    assert.isNull(page.summary)
    assert.isEmpty(page.evolution)
    assert.equal(page.pagination.total, 0)
    const population = await populationProps(client, user, vivarium)
    assert.isEmpty(population.inhabitants)
    assert.lengthOf(population.plannedInhabitants, 1)
  })

  test('UIX-35 the population makes the same number of queries with 1 and 10 inhabitants, the page of an inhabitant with 1 and 60 entries', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const first = await storeInhabitant(vivarium, { species: 'Species 0' })
    await storeMovement(first, '2026-01-10T18:00:00Z', 'arrival', 100)
    const queriesOf = (url: string) =>
      countQueries(() => client.get(url).withInertia().loginAs(user))
    const population = populationUrl(vivarium)
    const page = populationUrl(vivarium, first)
    /**
     * The first request also records the last activity of the user.
     */
    await queriesOf(population)
    const populationWithOne = await queriesOf(population)
    const pageWithOne = await queriesOf(page)

    for (let index = 1; index < 10; index++) {
      const inhabitant = await storeInhabitant(vivarium, { species: `Species ${index}` })
      await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)
      await storeMovement(inhabitant, '2026-01-12T18:00:00Z', 'death', 1)
    }
    const start = DateTime.fromISO('2026-01-11T00:00:00Z', { zone: 'utc' })
    for (let minute = 1; minute < 60; minute++) {
      await storeMovement(first, start.plus({ minutes: minute }).toISO()!, 'death', 1)
    }

    assert.equal(await queriesOf(population), populationWithOne)
    assert.equal(await queriesOf(page), pageWithOne)
  })
})

test.group('Interface: population, rendered pages', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.teardown(() => unfreezeNow())

  /**
   * The terms and the values of the summary, "Arrived 10".
   */
  function summaryOf(html: string) {
    const list = html.match(/<dl[^>]*data-summary[^>]*>([\s\S]*?)<\/dl>/)
    return [...(list?.[1] ?? '').matchAll(/<dt[\s\S]*?<\/dd>/g)].map(([total]) => textOf(total))
  }

  test('UIX-30 the line of an inhabitant shows its number, "Since" and its last change; without a change with a single entry', async ({
    client,
    assert,
  }) => {
    freezeNow('2026-01-20T12:00:00Z')
    const { user, vivarium } = await vivariumWithLog()
    const danios = await storeInhabitant(vivarium, { species: 'Danio' })
    await storeMovement(danios, '2025-12-10T18:00:00Z', 'arrival', 12)
    await storeMovement(danios, '2026-01-15T18:00:00Z', 'death', 2)
    const guppies = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppies, '2026-01-10T18:00:00Z', 'arrival', 6)
    await storeMovement(guppies, '2026-01-20T08:00:00Z', 'census', 6)
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 8)

    const page = await client.get(populationUrl(vivarium)).loginAs(user)
    assert.deepEqual(renderedItems(page, 'data-inhabitant'), [
      'Danio Since Dec 10, 2025 · −2 5 d ago 10',
      'Guppy Since Jan 10 · counted today 6',
      'Neon tetra Since Jan 10 8',
    ])
  })

  test('UIX-30 the days of the last change are those of the calendar of the user', async ({
    client,
    assert,
  }) => {
    /**
     * 01:00 on January 21 in Auckland; the death is at 23:00 on the 19th.
     */
    freezeNow('2026-01-20T12:00:00Z')
    const user = await UserFactory.merge({ timezone: 'Pacific/Auckland', locale: 'fr' }).create()
    const { vivarium } = await vivariumWithLog({}, user)
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 8)
    await storeMovement(neons, '2026-01-19T10:00:00Z', 'death', 1)

    const page = await client.get(populationUrl(vivarium)).loginAs(user)
    assert.deepEqual(renderedItems(page, 'data-inhabitant'), [
      'Neon tetra Depuis le 11 janv. · −1 il y a 2 j 7',
    ])
  })

  test('UIX-31 a line has its sparkline, dashed when it is not counted, and none with a single entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 8)
    const lineOf = async () => {
      const html = renderedPage(await client.get(populationUrl(vivarium)).loginAs(user))
      return html.split('data-inhabitant=')[1].split('</li>')[0]
    }
    assert.notInclude(await lineOf(), 'data-step-sparkline')

    await storeMovement(neons, '2026-01-15T18:00:00Z', 'death', 1)
    const counted = await lineOf()
    assert.match(counted, /<span[^>]*aria-hidden="true"[^>]*data-step-sparkline/)
    assert.notInclude(counted, 'stroke-dasharray')

    neons.counted = false
    await neons.save()
    assert.include(await lineOf(), 'stroke-dasharray')
  })

  test('UIX-32 the page of an inhabitant shows its summary, without what is 0', async ({
    client,
    assert,
  }) => {
    freezeNow('2026-01-20T12:00:00Z')
    const { user, vivarium } = await vivariumWithLog()
    const guppies = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppies, '2026-01-10T18:00:00Z', 'arrival', 10)
    await storeMovement(guppies, '2026-01-11T18:00:00Z', 'birth', 5)
    await storeMovement(guppies, '2026-01-12T18:00:00Z', 'death', 2)
    await storeMovement(guppies, '2026-01-13T18:00:00Z', 'census', 12)

    const page = await client.get(populationUrl(vivarium, guppies)).loginAs(user)
    assert.deepEqual(summaryOf(renderedPage(page)), [
      'Arrived 10',
      'Born here 5',
      'Died 2',
      'Count differences −1',
      'Last count Jan 13',
    ])
  })

  test('UIX-32 the curve writes the change of each step and is told to screen readers, in the language of the user', async ({
    client,
    assert,
  }) => {
    freezeNow('2026-01-20T12:00:00Z')
    const user = await UserFactory.merge({ locale: 'fr', timezone: 'UTC' }).create()
    const { vivarium } = await vivariumWithLog({}, user)
    const guppies = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppies, '2026-01-01T12:00:00Z', 'arrival', 10)
    await storeMovement(guppies, '2026-01-10T12:00:00Z', 'census', 7)

    const html = renderedPage(await client.get(populationUrl(vivarium, guppies)).loginAs(user))
    const changes = [...html.matchAll(/<span[^>]*data-change[^>]*>([^<]*)</g)].map(
      ([, text]) => text
    )
    assert.sameMembers([...new Set(changes)], ['+10', `écart\u00a0−3`])
    assert.include(textOf(html), 'Courbe de 2 entrées, du 1 janvier 2026 au 20 janvier 2026.')
  })

  test('UIX-33 with 60 entries, the curve omits the changes that would touch each other', async ({
    client,
    assert,
  }) => {
    freezeNow('2026-01-20T12:00:00Z')
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 100)
    const start = DateTime.fromISO('2026-01-11T00:00:00Z', { zone: 'utc' })
    for (let minute = 1; minute < 60; minute++) {
      await storeMovement(neons, start.plus({ minutes: minute }).toISO()!, 'death', 1)
    }

    const html = renderedPage(await client.get(populationUrl(vivarium, neons)).loginAs(user))
    const changes = html.match(/data-change/g) ?? []
    assert.isAtLeast(changes.length, 2)
    assert.isAtMost(changes.length, 6)
    assert.include(textOf(html), 'Curve of 60 entries')
  })

  test('UIX-34 the curve of an inhabitant that is not counted is an "estimate"; a planned one has neither summary nor curve', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const shrimps = await storeInhabitant(vivarium, { species: 'Shrimp', counted: false })
    for (const inhabitant of [neons, shrimps]) {
      await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 20)
      await storeMovement(inhabitant, '2026-01-12T18:00:00Z', 'census', 40)
    }
    const cardinals = await storeInhabitant(vivarium, { species: 'Cardinal tetra' })
    await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: cardinals.id,
      movement: 'arrival',
      quantity: 10,
    })
    const htmlOf = async (inhabitant: typeof neons) =>
      renderedPage(await client.get(populationUrl(vivarium, inhabitant)).loginAs(user))

    const estimated = await htmlOf(shrimps)
    assert.include(textOf(estimated), 'Over time estimate')
    assert.include(estimated, 'stroke-dasharray')
    const counted = await htmlOf(neons)
    assert.include(counted, 'data-step-curve')
    assert.notInclude(counted, 'data-estimate')
    assert.notInclude(counted, 'stroke-dasharray')
    const planned = await htmlOf(cardinals)
    assert.notInclude(planned, 'data-step-curve')
    assert.notInclude(planned, 'data-summary')
  })
})
