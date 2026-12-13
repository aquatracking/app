import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import LogEntry from '#models/log_entry'
import Inhabitant from '#models/inhabitant'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { deleteEntry, postEntry, putEntry, vivariumWithLog } from '#tests/helpers/log'
import {
  deleteInhabitant,
  inhabitantProps,
  movementForm,
  movementsOf,
  newInhabitant,
  populationUrl,
  postInhabitant,
  putInhabitant,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

const ARCHIVED = { type: 'error', message: 'This tank is archived: unarchive it to change it.' }

/**
 * Who sees and changes the population (docs/features/17-population.md,
 * "Qui peut faire quoi").
 */
test.group('Population: access', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('POP-18 a member creates an inhabitant, edits its card and its entries, but cannot delete it, nor sees "Delete"', async ({
    client,
    assert,
  }) => {
    const { user: owner, vivarium } = await vivariumWithLog()
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })

    const created = await postInhabitant(client, member, vivarium, newInhabitant())
    created.assertHeader('location', populationUrl(vivarium))
    const inhabitant = await Inhabitant.findByOrFail('species', 'Neon tetra')
    await putInhabitant(client, member, vivarium, inhabitant, { species: 'Cardinal tetra' })
    await inhabitant.refresh()
    assert.equal(inhabitant.species, 'Cardinal tetra')

    await postEntry(client, member, vivarium, movementForm(inhabitant, 'death', 1))
    const death = await LogEntry.query().where('movement', 'death').firstOrFail()
    assert.equal(death.authorId, member.id)
    await putEntry(client, member, vivarium, death.id, movementForm(inhabitant, 'death', 2))
    await death.refresh()
    assert.equal(death.quantity, 2)
    await deleteEntry(client, member, vivarium, death.id)
    assert.lengthOf(await movementsOf(inhabitant), 1)

    const alone = await storeInhabitant(vivarium, { species: 'Alone' })
    const refused = await deleteInhabitant(client, member, vivarium, alone)
    refused.assertFlashMessage('notification', {
      type: 'error',
      message: 'Reserved to the owner of the tank.',
    })
    assert.isNotNull(await Inhabitant.find(alone.id))

    const ofMember = await inhabitantProps(client, member, vivarium, alone)
    const ofOwner = await inhabitantProps(client, owner, vivarium, alone)
    const withEntries = await inhabitantProps(client, owner, vivarium, inhabitant)
    assert.isFalse(ofMember.canDelete)
    assert.isTrue(ofOwner.canDelete)
    assert.isFalse(withEntries.canDelete)
  })

  test('POP-32 a user who is neither owner nor member gets 404 on every route of the population', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const stranger = await UserFactory.create()

    const responses = [
      await client.get(populationUrl(vivarium)).withInertia().loginAs(stranger),
      await client.get(populationUrl(vivarium, inhabitant)).withInertia().loginAs(stranger),
      await postInhabitant(client, stranger, vivarium, newInhabitant({ species: 'Guppy' })),
      await putInhabitant(client, stranger, vivarium, inhabitant, { species: 'Changed' }),
      await deleteInhabitant(client, stranger, vivarium, inhabitant),
      await postEntry(client, stranger, vivarium, movementForm(inhabitant, 'arrival', 2)),
    ]

    for (const response of responses) {
      response.assertStatus(404)
    }
    const kept = await Inhabitant.query().where('vivarium_id', vivarium.id)
    assert.deepEqual(
      kept.map(({ species }) => species),
      ['Neon tetra']
    )
  })

  test('POP-32 an inhabitant of another vivarium named in the URL answers 404 and is neither edited nor deleted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const inhabitant = await storeInhabitant(other, { species: 'Neon tetra' })

    const responses = [
      await client.get(populationUrl(vivarium, inhabitant)).withInertia().loginAs(user),
      await putInhabitant(client, user, vivarium, inhabitant, { species: 'Changed' }),
      await deleteInhabitant(client, user, vivarium, inhabitant),
      await client
        .get(`${populationUrl(vivarium)}/not-an-id`)
        .withInertia()
        .loginAs(user),
    ]

    for (const response of responses) {
      response.assertStatus(404)
    }
    await inhabitant.refresh()
    assert.equal(inhabitant.species, 'Neon tetra')
  })

  test('POP-33 on an archived vivarium, the pages are readable without "New inhabitant", "New entry" nor menu, and every change is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const alone = await storeInhabitant(vivarium, { species: 'Alone' })
    const arrival = await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()

    const population = await client.get(populationUrl(vivarium)).loginAs(user)
    population.assertStatus(200)
    assert.include(population.text(), 'Neon tetra')
    assert.notInclude(textOf(renderedPage(population)), 'New inhabitant')
    const page = await client.get(populationUrl(vivarium, inhabitant)).loginAs(user)
    page.assertStatus(200)
    const rendered = renderedPage(page)
    assert.include(rendered, 'data-entry')
    assert.notInclude(textOf(rendered), 'New entry')
    for (const label of ['More actions', 'Actions of the']) {
      assert.notInclude(rendered, `aria-label="${label}`)
    }
    const { canDelete } = await inhabitantProps(client, user, vivarium, alone)
    assert.isFalse(canDelete)

    const responses = [
      await postInhabitant(client, user, vivarium, newInhabitant({ species: 'Guppy' })),
      await putInhabitant(client, user, vivarium, inhabitant, { species: 'Changed' }),
      await deleteInhabitant(client, user, vivarium, alone),
      await postEntry(client, user, vivarium, movementForm(inhabitant, 'arrival', 2)),
      await putEntry(client, user, vivarium, arrival.id, movementForm(inhabitant, 'arrival', 7)),
      await deleteEntry(client, user, vivarium, arrival.id),
    ]
    for (const response of responses) {
      response.assertFlashMessage('notification', ARCHIVED)
    }
    assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 2)
    await inhabitant.refresh()
    assert.equal(inhabitant.species, 'Neon tetra')
    assert.deepEqual(await movementsOf(inhabitant), ['2026-01-10T18:00:00Z arrival 5'])
  })
})
