import { test } from '@japa/runner'
import Vivarium from '#models/vivarium'
import LogEntry from '#models/log_entry'
import Inhabitant from '#models/inhabitant'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { vivariumWithLog } from '#tests/helpers/log'
import { fieldErrors } from '#tests/helpers/responses'
import { storePlanned, storeTask } from '#tests/helpers/routine'
import {
  countOf,
  deleteInhabitant,
  movementsOf,
  newInhabitant,
  populationUrl,
  postInhabitant,
  putInhabitant,
  renderedItems,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * The card of an inhabitant: its creation with its first entry, its
 * edition and its deletion (docs/features/17-population.md).
 */
test.group('Population: inhabitants', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('POP-1 creating "Néon bleu" with an arrival of 12 creates its card and its entry by the user, shown under Fauna with 12 and since the date of the arrival', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr', timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)

    const response = await postInhabitant(
      client,
      user,
      vivarium,
      newInhabitant({ species: 'Néon bleu', occurredAt: '2026-01-15T18:00' })
    )

    response.assertHeader('location', populationUrl(vivarium))
    const [inhabitant] = await Inhabitant.query().where('vivarium_id', vivarium.id)
    assert.include(inhabitant.serialize(), {
      species: 'Néon bleu',
      scientificName: 'Paracheirodon innesi',
      name: null,
      kind: 'fauna',
      counted: true,
    })
    const entries = await LogEntry.query().where('inhabitant_id', inhabitant.id)
    assert.lengthOf(entries, 1)
    assert.include(entries[0].serialize(), {
      category: 'inhabitants',
      movement: 'arrival',
      quantity: 12,
      authorId: user.id,
    })
    assert.equal(entries[0].occurredAt.toUTC().toISO(), '2026-01-15T17:00:00.000Z')

    const page = await client.get(populationUrl(vivarium)).loginAs(user)
    const [fauna] = renderedItems(page, 'data-group="fauna"', 'section')
    assert.include(fauna, 'Faune')
    assert.match(fauna, /Néon bleu Paracheirodon innesi Depuis le 15 janv\.( 2026)? 12$/)
    assert.lengthOf(renderedItems(page, 'data-group="flora"', 'section'), 0)
  })

  test('POP-2 a {$self} is refused on its field and nothing is created')
    .with([
      { case: 'empty species', field: 'species', form: { species: '' } },
      { case: 'species of spaces', field: 'species', form: { species: '   ' } },
      { case: 'species of 101 characters', field: 'species', form: { species: 'a'.repeat(101) } },
      { case: 'name of 51 characters', field: 'name', form: { name: 'a'.repeat(51) } },
      { case: 'kind out of the list', field: 'kind', form: { kind: 'mineral' } },
      { case: 'first entry without number', field: 'quantity', form: { quantity: null } },
      { case: 'arrival of 0', field: 'quantity', form: { quantity: 0 } },
      { case: 'arrival of 100,000', field: 'quantity', form: { quantity: 100_000 } },
    ])
    .run(async ({ client, assert }, { field, form }) => {
      const { user, vivarium } = await vivariumWithLog()

      const response = await postInhabitant(client, user, vivarium, newInhabitant(form))

      assert.isNotEmpty(fieldErrors(response, field))
      assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 0)
      assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 0)
    })

  test('POP-3 "Already present" creates a count, "Birth" a birth, refused for flora', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    await postInhabitant(
      client,
      user,
      vivarium,
      newInhabitant({ species: 'Corydoras', movement: 'census', quantity: 8 })
    )
    await postInhabitant(
      client,
      user,
      vivarium,
      newInhabitant({ species: 'Guppy fry', movement: 'birth', quantity: 20 })
    )
    const flora = await postInhabitant(
      client,
      user,
      vivarium,
      newInhabitant({ species: 'Java moss', kind: 'flora', movement: 'birth', quantity: 3 })
    )

    const bySpecies = async (species: string) =>
      movementsOf(await Inhabitant.findByOrFail('species', species))
    assert.deepEqual(await bySpecies('Corydoras'), ['2026-01-15T18:00:00Z census 8'])
    assert.deepEqual(await bySpecies('Guppy fry'), ['2026-01-15T18:00:00Z birth 20'])
    assert.deepEqual(fieldErrors(flora, 'movement'), [
      'A plant is not born: record its cuttings with a count',
    ])
    assert.isNull(await Inhabitant.findBy('species', 'Java moss'))
  })

  test('POP-4 a second "néon bleu" without name is refused on the name, accepted with a name or on another tank', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    await postInhabitant(client, user, vivarium, newInhabitant({ species: 'Néon bleu' }))

    const twin = await postInhabitant(
      client,
      user,
      vivarium,
      newInhabitant({ species: 'néon bleu' })
    )
    assert.deepEqual(fieldErrors(twin, 'name'), [
      'Another inhabitant of this tank already has this name: give it a name to tell them apart',
    ])
    assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 1)
    assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 1)

    await postInhabitant(
      client,
      user,
      vivarium,
      newInhabitant({ species: 'néon bleu', name: 'Banc du bas' })
    )
    await postInhabitant(client, user, other, newInhabitant({ species: 'Néon bleu' }))

    assert.lengthOf(await Inhabitant.query().where('vivarium_id', vivarium.id), 2)
    assert.lengthOf(await Inhabitant.query().where('vivarium_id', other.id), 1)
  })

  test('POP-5 an inhabitant not counted created with an arrival of 30 shows "≈ 30"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    await postInhabitant(
      client,
      user,
      vivarium,
      newInhabitant({ species: 'Red cherry shrimp', counted: false, quantity: 30 })
    )

    const page = await client.get(populationUrl(vivarium)).loginAs(user)
    const [row] = renderedItems(page, 'data-inhabitant')
    assert.include(row, 'Red cherry shrimp')
    assert.include(row, '≈ 30')
  })

  test('POP-15 the species, scientific name, name and "counted" of an inhabitant change, its kind is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, {
      species: 'Neon tetra',
      scientificName: 'Paracheirodon innesi',
    })
    await storeMovement(inhabitant, '2026-01-15T18:00:00Z', 'arrival', 12)

    const edited = await putInhabitant(client, user, vivarium, inhabitant, {
      species: 'Cardinal tetra',
      scientificName: 'Paracheirodon axelrodi',
      name: 'Top school',
      counted: false,
    })
    edited.assertHeader('location', populationUrl(vivarium, inhabitant))
    edited.assertFlashMessage('notification', { type: 'success', message: 'Card edited.' })
    await inhabitant.refresh()
    assert.include(inhabitant.serialize(), {
      species: 'Cardinal tetra',
      scientificName: 'Paracheirodon axelrodi',
      name: 'Top school',
      counted: false,
    })

    const withKind = await putInhabitant(client, user, vivarium, inhabitant, {
      species: 'Cardinal tetra',
      kind: 'flora',
    })
    assert.deepEqual(fieldErrors(withKind, 'kind'), ['Fauna or flora cannot change after creation'])
    await inhabitant.refresh()
    assert.equal(inhabitant.kind, 'fauna')
    assert.equal(inhabitant.name, 'Top school')

    await putInhabitant(client, user, vivarium, inhabitant, {
      species: 'Cardinal tetra',
      scientificName: '',
      name: '',
    })
    await inhabitant.refresh()
    assert.isNull(inhabitant.scientificName)
    assert.isNull(inhabitant.name)
  })

  test('POP-16 counting an inhabitant with a death without number is refused, with only a removal without number it is accepted and the removal keeps editable', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const shrimps = await storeInhabitant(vivarium, { species: 'Shrimp', counted: false })
    await storeMovement(shrimps, '2026-01-10T18:00:00Z', 'arrival', 30)
    const death = await storeMovement(shrimps, '2026-01-12T18:00:00Z', 'death')
    const moss = await storeInhabitant(vivarium, { species: 'Moss', counted: false })
    await storeMovement(moss, '2026-01-10T18:00:00Z', 'arrival', 3)
    const removal = await storeMovement(moss, '2026-01-12T18:00:00Z', 'removal')

    const refused = await putInhabitant(client, user, vivarium, shrimps, {
      species: 'Shrimp',
      counted: true,
    })
    assert.deepEqual(fieldErrors(refused, 'counted'), [
      'Some entries have no count: complete them before counting this inhabitant',
    ])
    await shrimps.refresh()
    assert.isFalse(shrimps.counted)
    await death.delete()

    await putInhabitant(client, user, vivarium, moss, { species: 'Moss', counted: true })
    await moss.refresh()
    assert.isTrue(moss.counted)

    const comment = await client
      .put(`/vivariums/${vivarium.id}/log/${removal.id}`)
      .withInertia()
      .header('referer', `/vivariums/${vivarium.id}/activity`)
      .json({
        category: 'inhabitants',
        inhabitantId: moss.id,
        movement: 'removal',
        occurredAt: '2026-01-12T18:00',
        comment: 'Given to a friend',
      })
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)
    comment.assertStatus(303)
    await removal.refresh()
    assert.equal(removal.comment, 'Given to a friend')
    assert.isNull(removal.quantity)
  })

  test('POP-17 the owner deletes an inhabitant nothing designates; one with an entry, a task or a planned entry is kept, by the database too', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const alone = await storeInhabitant(vivarium, { species: 'Alone' })
    const withEntry = await storeInhabitant(vivarium, { species: 'With entry' })
    const entry = await storeMovement(withEntry, '2026-01-15T18:00:00Z', 'arrival', 2)
    const withTask = await storeInhabitant(vivarium, { species: 'With task' })
    await storeTask(
      vivarium,
      { category: 'inhabitants', inhabitantId: withTask.id, movement: 'census' },
      { frequency: 'month', monthDay: 1, startsOn: '2026-01-01' }
    )
    const withPlanned = await storeInhabitant(vivarium, { species: 'With planned' })
    await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: withPlanned.id,
    })

    const deleted = await deleteInhabitant(client, user, vivarium, alone)
    deleted.assertHeader('location', populationUrl(vivarium))
    deleted.assertFlashMessage('notification', {
      type: 'success',
      message: 'Inhabitant deleted.',
    })
    assert.isNull(await Inhabitant.find(alone.id))

    const refusals = [
      [withEntry, 'Delete its log entries first.'],
      [withTask, 'A task or a planned entry is about this inhabitant.'],
      [withPlanned, 'A task or a planned entry is about this inhabitant.'],
    ] as const
    for (const [inhabitant, message] of refusals) {
      const response = await deleteInhabitant(client, user, vivarium, inhabitant)
      response.assertFlashMessage('notification', { type: 'error', message })
      assert.isNotNull(await Inhabitant.find(inhabitant.id), inhabitant.species)
    }

    for (const inhabitant of [withEntry, withTask, withPlanned]) {
      const trx = await db.transaction()
      try {
        await assert.rejects(() => trx.from('inhabitants').where('id', inhabitant.id).delete())
      } finally {
        await trx.rollback()
      }
    }

    await entry.delete()
    assert.deepEqual(await countOf(vivarium, withEntry), { count: 0, former: true })
    const page = await client.get(populationUrl(vivarium)).loginAs(user)
    assert.include(renderedItems(page, 'data-former', 'details')[0], 'With entry No entries')
    const later = await deleteInhabitant(client, user, vivarium, withEntry)
    later.assertHeader('location', populationUrl(vivarium))
    assert.isNull(await Inhabitant.find(withEntry.id))
  })

  test('POP-19 deleting the account of an owner deletes their vivarium, its inhabitants and their entries', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const admin = await UserFactory.merge({ isAdmin: true }).create()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(inhabitant, '2026-01-15T18:00:00Z', 'arrival', 12, { authorId: user.id })

    const response = await client
      .delete(`/admin/users/${user.id}`)
      .withInertia()
      .header('referer', '/admin/users')
      .form({ email: user.email })
      .withCsrfToken()
      .loginAs(admin)
      .redirects(0)

    response.assertStatus(303)
    assert.isNull(await Vivarium.find(vivarium.id))
    assert.isNull(await Inhabitant.find(inhabitant.id))
    assert.lengthOf(await LogEntry.query().where('inhabitant_id', inhabitant.id), 0)
  })
})
