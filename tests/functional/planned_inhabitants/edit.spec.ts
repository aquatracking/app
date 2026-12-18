import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import Inhabitant from '#models/inhabitant'
import testUtils from '@adonisjs/core/services/test_utils'
import { fieldErrors } from '#tests/helpers/responses'
import { vivariumWithLog } from '#tests/helpers/log'
import { plannedUrl, sendForm, storePlanned } from '#tests/helpers/routine'
import { storeInhabitant } from '#tests/helpers/population'

/**
 * Editing the arrival planned of a planned inhabitant
 * (docs/features/18-planned-inhabitants.md, "Modifier").
 */
test.group('Planned inhabitants: edit', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('PLI-14 the date, the quantity, the comment, the instructions and a birth are accepted; another category, inhabitant, a count or no movement are refused and nothing changes', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Blue neon' })
    const other = await storeInhabitant(vivarium, { species: 'Cardinal' })
    const entry = await storePlanned(vivarium, {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'arrival',
      quantity: 10,
    })
    const dueOn = DateTime.now().setZone(user.timezone).plus({ days: 5 }).toISODate()!
    const form = {
      category: 'inhabitants',
      inhabitantId: inhabitant.id,
      movement: 'arrival',
      quantity: '8',
      comment: 'Ordered from the shop',
      instructions: 'Acclimate slowly',
      dueOn,
    }
    const send = (changes: Record<string, unknown>) =>
      sendForm(client, user, 'put', plannedUrl(vivarium, entry), { ...form, ...changes })

    const edited = await send({})
    edited.assertFlashMessage('notification', {
      type: 'success',
      message: 'Planned entry updated.',
    })
    await entry.refresh()
    assert.include(entry.serialize(), {
      quantity: 8,
      comment: 'Ordered from the shop',
      instructions: 'Acclimate slowly',
    })
    assert.equal(entry.dueOn!.toISODate(), dueOn)

    await send({ quantity: null })
    await entry.refresh()
    assert.isNull(entry.quantity)

    await send({ movement: 'birth', quantity: '8' })
    await entry.refresh()
    assert.equal(entry.movement, 'birth')

    for (const [changes, field, message] of [
      [
        { category: 'note', inhabitantId: null, movement: null, quantity: null },
        'category',
        'This inhabitant has not arrived yet: its planned arrival keeps its category and its inhabitant',
      ],
      [
        { inhabitantId: other.id },
        'inhabitantId',
        'This inhabitant has not arrived yet: its planned arrival keeps its category and its inhabitant',
      ],
      [
        { movement: 'census' },
        'movement',
        'This inhabitant has not arrived yet: only its arrival or its birth can be planned',
      ],
      [
        { movement: null, quantity: null },
        'movement',
        'This inhabitant has not arrived yet: only its arrival or its birth can be planned',
      ],
    ] as const) {
      const refused = await send(changes)
      assert.deepEqual(fieldErrors(refused, field), [message], JSON.stringify(changes))
      await entry.refresh()
      assert.include(entry.serialize(), {
        category: 'inhabitants',
        inhabitantId: inhabitant.id,
        movement: 'birth',
        quantity: 8,
      })
    }
    assert.isNotNull(await Inhabitant.find(inhabitant.id))
  })
})
