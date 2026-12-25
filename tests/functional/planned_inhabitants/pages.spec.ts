import { test } from '@japa/runner'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { postEntry, vivariumWithLog } from '#tests/helpers/log'
import { storePlanned } from '#tests/helpers/routine'
import {
  movementForm,
  populationUrl,
  renderedItems,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * A planned inhabitant: a card without entry, and its arrival (or birth)
 * planned.
 */
async function plannedInhabitant(
  vivarium: Vivarium,
  species = 'Blue neon',
  movement: 'arrival' | 'birth' = 'arrival'
) {
  const inhabitant = await storeInhabitant(vivarium, { species })
  const entry = await storePlanned(vivarium, {
    category: 'inhabitants',
    inhabitantId: inhabitant.id,
    movement,
    quantity: 10,
  })
  return { inhabitant, entry }
}

/**
 * A member of the vivarium.
 */
async function memberOf(vivarium: Vivarium, attributes: Partial<User> = {}) {
  const member = await UserFactory.merge(attributes).create()
  await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
  return member
}

/**
 * The pages of a planned inhabitant and the population
 * (docs/features/18-planned-inhabitants.md, "Page « Population »" and
 * "Page d'un habitant prévu"), rendered by the server (SSR).
 */
test.group('Planned inhabitants: pages', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('PLI-15 the page of a planned inhabitant shows "Not arrived yet" and its planned lines with "Done" and their menu, without entries, "New entry" nor "Delete", for the owner and a member', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const member = await memberOf(vivarium)
    const { inhabitant } = await plannedInhabitant(vivarium)

    for (const viewer of [user, member]) {
      const page = await client.get(populationUrl(vivarium, inhabitant)).loginAs(viewer)
      page.assertStatus(200)
      const html = renderedPage(page)
      const text = textOf(html)
      assert.include(text, 'Not arrived yet')
      assert.notInclude(html, 'data-count')
      assert.include(html, 'data-section="planned"')
      assert.include(html, 'data-done')
      assert.include(text, 'Arrival · Blue neon · 10')
      assert.include(html, 'aria-label="Actions of &quot;Arrival · Blue neon · 10&quot;"')
      assert.notInclude(html, 'data-entry=')
      assert.notInclude(text, 'New entry')
      assert.include(html, 'aria-label="More actions"')

      const props = await client
        .get(populationUrl(vivarium, inhabitant))
        .withInertia()
        .loginAs(viewer)
      assert.isFalse(props.inertiaProps.canDelete)
    }
  })

  test('PLI-15 a planned inhabitant with only a birth planned is "Not born yet"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { inhabitant } = await plannedInhabitant(vivarium, 'Guppy', 'birth')

    const page = await client.get(populationUrl(vivarium, inhabitant)).loginAs(user)

    const text = textOf(renderedPage(page))
    assert.include(text, 'Not born yet')
    assert.notInclude(text, 'Not arrived yet')
  })

  test('PLI-15 "Done" from the page of a planned inhabitant comes back to it, which then shows its number and its first entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { inhabitant, entry } = await plannedInhabitant(vivarium)

    const done = await postEntry(
      client,
      user,
      vivarium,
      { ...movementForm(inhabitant, 'arrival', 10), plannedEntryId: entry.id },
      { from: 'inhabitant', inhabitant: inhabitant.id }
    )
    done.assertStatus(302)
    assert.equal(done.header('location'), populationUrl(vivarium, inhabitant))

    const page = await client.get(populationUrl(vivarium, inhabitant)).loginAs(user)
    const html = renderedPage(page)
    assert.notInclude(textOf(html), 'Not arrived yet')
    assert.match(html, /data-count[^>]*>10</)
    assert.include(html, 'data-entry=')
    assert.include(textOf(html), 'New entry')
  })

  test('PLI-16 in "Planned" of the population, the displayed name of a line that designates an inhabitant links to its page', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { inhabitant } = await plannedInhabitant(vivarium)
    const guppy = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppy, '2026-01-10T18:00:00Z', 'arrival', 5)
    await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: guppy.id,
      movement: 'arrival',
      quantity: 3,
    })

    const page = await client.get(populationUrl(vivarium)).loginAs(user)

    const planned = renderedPage(page).split('data-section="planned"')[1].split('</section>')[0]
    for (const [one, name] of [
      [inhabitant, 'Blue neon'],
      [guppy, 'Guppy'],
    ] as const) {
      assert.match(
        planned,
        new RegExp(`<a[^>]*href="${populationUrl(vivarium, one)}"[^>]*>${name}</a>`),
        name
      )
    }
    assert.include(textOf(planned), 'Arrival · Blue neon · 10')
  })

  test('PLI-16 with only planned inhabitants, the population shows "Planned" then each under its group with its number planned and with the year of an arrival a year away, without the empty state or a number beside the group', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { inhabitant } = await plannedInhabitant(vivarium)
    await storePlanned(
      vivarium,
      {
        category: 'inhabitants',
        inhabitantId: inhabitant.id,
        movement: 'arrival',
        quantity: 5,
      },
      '2099-03-04'
    )
    const guppy = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: guppy.id,
      movement: 'birth',
    })

    const page = await client.get(populationUrl(vivarium)).loginAs(user)

    const html = renderedPage(page)
    const text = textOf(html)
    assert.isBelow(html.indexOf('data-section="planned"'), html.indexOf('data-group="fauna"'))
    assert.deepEqual(renderedItems(page, 'data-inhabitant'), [
      'Blue neon Arrival Wednesday, March 4, 2099 15 planned',
      'Guppy Birth, no date Planned',
    ])
    assert.include(text, 'Population No inhabitants')
    assert.include(text, 'Fauna Blue neon')
    assert.notInclude(text, 'No inhabitants for now')
    assert.notInclude(html, 'data-empty-action')
    assert.notInclude(html, 'data-former')
  })

  test('PLI-16 with planned and former inhabitants but none current, the former inhabitants stay folded', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    await plannedInhabitant(vivarium)
    const guppy = await storeInhabitant(vivarium, { species: 'Guppy' })
    await storeMovement(guppy, '2026-01-10T18:00:00Z', 'arrival', 3)
    await storeMovement(guppy, '2026-02-10T18:00:00Z', 'death', 3)

    const page = await client.get(populationUrl(vivarium)).loginAs(user)

    const html = renderedPage(page)
    assert.match(html, /<details[^>]*data-former/)
    assert.notMatch(html, /<details[^>]*open[^>]*data-former/)
    assert.notInclude(textOf(html), 'No inhabitants for now')
  })

  test('PLI-25 the page of a planned inhabitant is in the language of the user', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumWithLog({}, owner)
    const { inhabitant } = await plannedInhabitant(vivarium, 'Néon bleu')
    const { inhabitant: guppy } = await plannedInhabitant(vivarium, 'Guppy', 'birth')

    const arriving = textOf(
      renderedPage(await client.get(populationUrl(vivarium, inhabitant)).loginAs(owner))
    )
    assert.include(arriving, 'Pas encore arrivé')
    assert.include(arriving, 'Prévu')
    const born = textOf(
      renderedPage(await client.get(populationUrl(vivarium, guppy)).loginAs(owner))
    )
    assert.include(born, 'Pas encore né')
  })
})
