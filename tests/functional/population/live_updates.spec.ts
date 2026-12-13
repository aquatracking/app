import { test } from '@japa/runner'
import VivariumMember from '#models/vivarium_member'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { postEntry, vivariumWithLog } from '#tests/helpers/log'
import { recordBroadcasts, settle } from '#tests/helpers/live_updates'
import {
  deleteInhabitant,
  movementForm,
  newInhabitant,
  postInhabitant,
  putInhabitant,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * The signals of the population (docs/features/17-population.md, "Mises
 * à jour en direct").
 */
test.group('Population: live updates', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('POP-38 creating, editing and deleting an inhabitant and recording an "inhabitants" entry each signal once on the log topic to the users who see the vivarium; a refused write signals nothing', async ({
    client,
    assert,
  }) => {
    const { user: owner, vivarium } = await vivariumWithLog()
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    const stranger = await UserFactory.create()
    const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 3)
    const alone = await storeInhabitant(vivarium, { species: 'Alone' })
    const channels = [`users/${member.id}`, `users/${owner.id}`].sort()

    const signalsOf = async (write: () => Promise<unknown>) => {
      const { broadcasts, stop } = recordBroadcasts()
      await write()
      await settle()
      stop()
      return broadcasts
        .map(({ channel, payload }) => ({ channel, payload }))
        .sort((one, other) => one.channel.localeCompare(other.channel))
    }
    const once = channels.map((channel) => ({
      channel,
      payload: { vivariumId: vivarium.id, topic: 'log' },
    }))

    for (const [name, write] of [
      [
        'create',
        () => postInhabitant(client, member, vivarium, newInhabitant({ species: 'Guppy' })),
      ],
      ['edit', () => putInhabitant(client, member, vivarium, inhabitant, { species: 'Cardinal' })],
      ['delete', () => deleteInhabitant(client, owner, vivarium, alone)],
      ['entry', () => postEntry(client, member, vivarium, movementForm(inhabitant, 'death', 1))],
    ] as const) {
      assert.deepEqual(await signalsOf(write), once, name)
    }

    for (const [name, write] of [
      ['negative', () => postEntry(client, owner, vivarium, movementForm(inhabitant, 'death', 9))],
      [
        'invalid card',
        () => postInhabitant(client, owner, vivarium, newInhabitant({ species: '' })),
      ],
      ['delete with entries', () => deleteInhabitant(client, owner, vivarium, inhabitant)],
      ['stranger', () => putInhabitant(client, stranger, vivarium, inhabitant, { species: 'X' })],
    ] as const) {
      assert.deepEqual(await signalsOf(write), [], name)
    }
  })
})
