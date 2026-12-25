import { test } from '@japa/runner'
import LogEntry from '#models/log_entry'
import testUtils from '@adonisjs/core/services/test_utils'
import { fieldErrors } from '#tests/helpers/responses'
import { deleteEntry, postEntry, putEntry, vivariumWithLog } from '#tests/helpers/log'
import {
  countOf,
  inhabitantProps,
  movementForm,
  movementsOf,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * The number of an inhabitant, computed from its entries, and the rules
 * that keep it sound (docs/features/17-population.md, "Nombre").
 */
test.group('Population: number', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  async function neons(counted = true) {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra', counted })
    return { user, vivarium, inhabitant }
  }

  test('POP-6 an arrival of 12, a death of 2, a birth of 5 and a removal of 3 give 12, with the number after each entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons()
    for (const [movement, quantity, day] of [
      ['arrival', 12, 10],
      ['death', 2, 11],
      ['birth', 5, 12],
      ['removal', 3, 13],
    ] as const) {
      const response = await postEntry(
        client,
        user,
        vivarium,
        movementForm(inhabitant, movement, quantity, `2026-01-${day}T18:00`)
      )
      response.assertStatus(302)
    }

    assert.deepEqual(await countOf(vivarium, inhabitant), { count: 12, former: false })
    const { inhabitant: card, entries } = await inhabitantProps(client, user, vivarium, inhabitant)
    assert.equal(card.count, 12)
    assert.deepEqual(
      entries.map(({ movement, countAfter }) => `${movement} ${countAfter}`),
      ['removal 12', 'birth 15', 'death 10', 'arrival 12']
    )
  })

  test('POP-7 a count replaces the number and shows its difference with its sign, none when it is 0, for an inhabitant not counted or on a first entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons()
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 12)
    await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'census', 10, '2026-01-11T18:00')
    )
    await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'arrival', 3, '2026-01-12T18:00')
    )
    await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'census', 13, '2026-01-13T18:00')
    )
    await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'census', 15, '2026-01-14T18:00')
    )
    const shrimps = await storeInhabitant(vivarium, { species: 'Shrimp', counted: false })
    await storeMovement(shrimps, '2026-01-10T18:00:00Z', 'arrival', 30)
    await postEntry(client, user, vivarium, movementForm(shrimps, 'census', 40, '2026-01-11T18:00'))

    const { entries } = await inhabitantProps(client, user, vivarium, inhabitant)
    assert.deepEqual(
      entries.map(({ movement, countAfter, difference }) => [movement, countAfter, difference]),
      [
        ['census', 15, 2],
        ['census', 13, null],
        ['arrival', 13, null],
        ['census', 10, -2],
        ['arrival', 12, null],
      ]
    )
    const { entries: estimated } = await inhabitantProps(client, user, vivarium, shrimps)
    assert.deepEqual(
      estimated.map(({ countAfter, difference }) => [countAfter, difference]),
      [
        [40, null],
        [30, null],
      ]
    )

    const cardinals = await storeInhabitant(vivarium, { species: 'Cardinal tetra' })
    await postEntry(
      client,
      user,
      vivarium,
      movementForm(cardinals, 'census', 8, '2026-01-10T18:00')
    )
    const { entries: first } = await inhabitantProps(client, user, vivarium, cardinals)
    assert.deepEqual(
      first.map(({ movement, countAfter, difference }) => [movement, countAfter, difference]),
      [['census', 8, null]]
    )

    const page = await client
      .get(`/vivariums/${vivarium.id}/population/${inhabitant.id}`)
      .loginAs(user)
    assert.include(page.text(), `Count · 10 · difference\u00a0−2`)
    assert.include(page.text(), `Count · 15 · difference\u00a0+2`)
  })

  test('POP-8 on 5 neons, a death of 7, a death before their arrival and the deletion of the arrival a death follows are refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons()
    const arrival = await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)
    await storeMovement(inhabitant, '2026-01-12T18:00:00Z', 'death', 1)
    const before = await movementsOf(inhabitant)

    const tooMany = await postEntry(client, user, vivarium, movementForm(inhabitant, 'death', 7))
    const tooEarly = await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'death', 1, '2026-01-09T18:00')
    )
    const deletion = await deleteEntry(client, user, vivarium, arrival.id)

    assert.deepEqual(fieldErrors(tooMany, 'quantity'), [
      'There are only 4 individuals at that time',
    ])
    assert.deepEqual(fieldErrors(tooEarly, 'quantity'), ['There are no individuals at that time'])
    deletion.assertFlashMessage('notification', {
      type: 'error',
      message: 'The count would become negative on January 12, 2026',
    })
    assert.deepEqual(await movementsOf(inhabitant), before)
  })

  test('POP-8 an entry that would make a later death exceed the number of that time is refused with the date of that death', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons()
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)
    await storeMovement(inhabitant, '2026-01-12T18:00:00Z', 'death', 4)
    const before = await movementsOf(inhabitant)

    const refused = await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'death', 2, '2026-01-11T18:00')
    )

    assert.deepEqual(fieldErrors(refused, 'quantity'), [
      'The count would become negative on January 12, 2026',
    ])
    assert.deepEqual(await movementsOf(inhabitant), before)
  })

  test('POP-9 moving a death before the arrival, or raising it beyond the number of that time, is refused and the entry stays as it was', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons()
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)
    const death = await storeMovement(inhabitant, '2026-01-12T18:00:00Z', 'death', 1)
    const before = await movementsOf(inhabitant)

    const moved = await putEntry(
      client,
      user,
      vivarium,
      death.id,
      movementForm(inhabitant, 'death', 1, '2026-01-09T18:00')
    )
    const raised = await putEntry(
      client,
      user,
      vivarium,
      death.id,
      movementForm(inhabitant, 'death', 6, '2026-01-12T18:00')
    )

    assert.isNotEmpty(fieldErrors(moved, 'quantity'))
    assert.deepEqual(fieldErrors(raised, 'quantity'), ['There are only 5 individuals at that time'])
    assert.deepEqual(await movementsOf(inhabitant), before)
  })

  test('POP-9 lowering an arrival a death follows below that death is refused with the date of the death, and the arrival stays as it was', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons()
    const arrival = await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)
    await storeMovement(inhabitant, '2026-01-12T18:00:00Z', 'death', 4)
    const before = await movementsOf(inhabitant)

    const lowered = await putEntry(
      client,
      user,
      vivarium,
      arrival.id,
      movementForm(inhabitant, 'arrival', 3, '2026-01-10T18:00')
    )

    assert.deepEqual(fieldErrors(lowered, 'quantity'), [
      'The count would become negative on January 12, 2026',
    ])
    assert.deepEqual(await movementsOf(inhabitant), before)
  })

  test('POP-10 a death of 12 on 12 neons makes them former inhabitants, left on the date of the death even after a later count of 0, and a new arrival brings them back', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons()
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 12)
    await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'death', 12, '2026-01-12T18:00')
    )

    let { inhabitant: card } = await inhabitantProps(client, user, vivarium, inhabitant)
    assert.include(card, { count: 0, former: true, departedAt: '2026-01-12T18:00:00Z' })

    await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'census', 0, '2026-01-14T18:00')
    )
    ;({ inhabitant: card } = await inhabitantProps(client, user, vivarium, inhabitant))
    assert.include(card, { count: 0, former: true, departedAt: '2026-01-12T18:00:00Z' })

    await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'arrival', 6, '2026-01-16T18:00')
    )
    ;({ inhabitant: card } = await inhabitantProps(client, user, vivarium, inhabitant))
    assert.include(card, { count: 6, former: false, departedAt: null })
  })

  test('POP-11 an inhabitant not counted keeps its estimate after a death without number, a removal without number brings it to 0, and nothing more can leave', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons(false)
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 30)

    await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'death', null, '2026-01-11T18:00')
    )
    assert.deepEqual(await countOf(vivarium, inhabitant), { count: 30, former: false })
    await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'removal', null, '2026-01-12T18:00')
    )
    assert.deepEqual(await countOf(vivarium, inhabitant), { count: 0, former: true })
    const refused = await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'death', null, '2026-01-13T18:00')
    )
    assert.deepEqual(fieldErrors(refused, 'quantity'), [
      'This inhabitant has no individuals left at that time',
    ])
    assert.lengthOf(await movementsOf(inhabitant), 3)
  })

  test('POP-11 an arrival of 30, a removal without number then an arrival of 10 show 30, 0 and 10; deleting the arrival of 10 a death without number follows is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons(false)
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 30)
    await storeMovement(inhabitant, '2026-01-11T18:00:00Z', 'removal')
    const arrival = await storeMovement(inhabitant, '2026-01-12T18:00:00Z', 'arrival', 10)

    const { entries } = await inhabitantProps(client, user, vivarium, inhabitant)
    assert.deepEqual(
      entries.map(({ countAfter }) => countAfter),
      [10, 0, 30]
    )

    await storeMovement(inhabitant, '2026-01-13T18:00:00Z', 'death')
    const deletion = await deleteEntry(client, user, vivarium, arrival.id)
    deletion.assertFlashMessage('notification', {
      type: 'error',
      message: 'The entry of January 13, 2026 would have no individuals left',
    })
    assert.isNotNull(await LogEntry.find(arrival.id))
  })

  test('POP-11 a count of 0 dated before a death without number of an inhabitant not counted is refused with the date of the death, when created as when edited', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons(false)
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 30)
    const census = await storeMovement(inhabitant, '2026-01-11T18:00:00Z', 'census', 25)
    await storeMovement(inhabitant, '2026-01-13T18:00:00Z', 'death')
    const before = await movementsOf(inhabitant)
    const message = ['The entry of January 13, 2026 would have no individuals left']

    const created = await postEntry(
      client,
      user,
      vivarium,
      movementForm(inhabitant, 'census', 0, '2026-01-12T18:00')
    )
    const edited = await putEntry(
      client,
      user,
      vivarium,
      census.id,
      movementForm(inhabitant, 'census', 0, '2026-01-11T18:00')
    )

    assert.deepEqual(fieldErrors(created, 'quantity'), message)
    assert.deepEqual(fieldErrors(edited, 'quantity'), message)
    assert.deepEqual(await movementsOf(inhabitant), before)
  })

  test('POP-13 two entries at the same instant are counted in the order of their creation', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons()
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 5)

    await postEntry(client, user, vivarium, movementForm(inhabitant, 'census', 10))
    await postEntry(client, user, vivarium, movementForm(inhabitant, 'arrival', 2))

    assert.deepEqual(await countOf(vivarium, inhabitant), { count: 12, former: false })
  })

  test('POP-14 deleting or moving the first entry of an inhabitant not counted so that its oldest entry has no number is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons(false)
    const arrival = await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 30)
    await storeMovement(inhabitant, '2026-01-12T18:00:00Z', 'death')
    const before = await movementsOf(inhabitant)

    const deletion = await deleteEntry(client, user, vivarium, arrival.id)
    const moved = await putEntry(
      client,
      user,
      vivarium,
      arrival.id,
      movementForm(inhabitant, 'arrival', 30, '2026-01-14T18:00')
    )

    deletion.assertFlashMessage('notification', {
      type: 'error',
      message: 'The oldest entry of an inhabitant must have a count',
    })
    assert.deepEqual(fieldErrors(moved, 'quantity'), [
      'The oldest entry of an inhabitant must have a count',
    ])
    assert.deepEqual(await movementsOf(inhabitant), before)
  })

  test('POP-16 a removal without number brings 12 counted neons to 0, shown "Removal · all"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, inhabitant } = await neons()
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 12)

    await postEntry(client, user, vivarium, movementForm(inhabitant, 'removal', null))

    assert.deepEqual(await countOf(vivarium, inhabitant), { count: 0, former: true })
    const page = await client
      .get(`/vivariums/${vivarium.id}/population/${inhabitant.id}`)
      .loginAs(user)
    assert.include(page.text(), 'Removal · all')
  })
})
