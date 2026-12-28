import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'

type NavigationVivarium = {
  id: string
  kind: string
  name: string
  imageUrl: string | null
  waterType: string | null
  climate: string | null
  volumeLiters: number | null
  isOwner: boolean
  tankShape: number
  framing: unknown
}

test.group('Navigation', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('VIV-22 every page lists the vivariums in service the user owns or is a member of, by name', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    const nano = await VivariumFactory.merge({ userId: user.id, name: 'Nano' }).create()
    await VivariumFactory.merge({
      userId: user.id,
      name: 'Old',
      archivedAt: DateTime.now(),
    }).create()
    await VivariumFactory.merge({ userId: other.id, name: 'Not mine' }).create()
    const shared = await VivariumFactory.merge({ userId: other.id, name: 'Discus' }).create()
    await VivariumMember.create({ vivariumId: shared.id, userId: user.id })
    const sharedArchived = await VivariumFactory.merge({
      userId: other.id,
      name: 'Gone',
      archivedAt: DateTime.now(),
    }).create()
    await VivariumMember.create({ vivariumId: sharedArchived.id, userId: user.id })

    for (const url of ['/', '/profile', `/vivariums/${nano.id}`]) {
      const response = await client.get(url).withInertia().loginAs(user)

      response.assertStatus(200)
      const { navigationVivariums } = response.inertiaProps as {
        navigationVivariums: NavigationVivarium[]
      }
      assert.deepEqual(
        navigationVivariums.map((vivarium) => vivarium.name),
        ['Discus', 'Nano'],
        url
      )
      assert.deepEqual(navigationVivariums[1], {
        id: nano.id,
        kind: nano.kind,
        name: 'Nano',
        imageUrl: null,
        waterType: nano.waterType,
        climate: nano.climate,
        volumeLiters: null,
        isOwner: true,
        tankShape: 2.25,
        framing: null,
      })
    }
  })

  test('VIV-22 a page without session gets no vivarium', async ({ client, assert }) => {
    await UserFactory.create()

    const response = await client.get('/login').withInertia()

    response.assertStatus(200)
    assert.notProperty(response.inertiaProps, 'navigationVivariums')
  })

  test('VIV-23 the sidebar is collapsed only when its cookie says so', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()

    for (const [cookie, open] of [
      [undefined, true],
      ['false', false],
      ['true', true],
      ['other', true],
    ] as const) {
      const request = client.get('/').withInertia().loginAs(user)
      /**
       * Written by the browser as is, not encoded by Adonis like a plain
       * cookie of the test client (withPlainCookie).
       */
      if (cookie) request.cookiesJar.sidebar_state = { name: 'sidebar_state', value: cookie }
      const response = await request

      const { sidebarOpen } = response.inertiaProps as { sidebarOpen: boolean }
      assert.equal(sidebarOpen, open, `cookie ${cookie}`)
    }
  })
})
