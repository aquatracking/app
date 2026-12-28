import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { memberOf } from '#tests/helpers/activity'
import { FRAMING, storeCover, storePhoto } from '#tests/helpers/photos'
import { renderedButtons, renderedPage, textOf } from '#tests/helpers/responses'

const HINT = 'To show a photo in the tank, open it'

const day = (date: string) => DateTime.fromISO(date, { zone: 'utc' })

async function visit(client: ApiClient, user: User, vivarium: Vivarium, path: string) {
  const response = await client.get(`/vivariums/${vivarium.id}${path}`).loginAs(user)
  response.assertStatus(200)
  return response
}

/**
 * The months of the grid as rendered by the server: their title, and the
 * photos below each.
 */
function monthsOf(page: ApiResponse) {
  return renderedPage(page)
    .split('<section')
    .slice(1)
    .filter((section) => /^[^>]*data-month=/.test(section))
    .map((section) => ({
      title: textOf(section.match(/<h2[\s\S]*?<\/h2>/)![0]),
      photos: [...section.matchAll(/data-photo="([^"]+)"/g)].map(([, id]) => id),
    }))
}

/**
 * The tabs of the page and the current one, null without any.
 */
function tabsOf(page: ApiResponse) {
  const nav = renderedPage(page).match(/<nav[^>]*data-link-tabs[\s\S]*?<\/nav>/)?.[0]
  if (!nav) return null
  return [...nav.matchAll(/<a([^>]*)>([\s\S]*?)<\/a>/g)].map(
    ([, attributes, label]) =>
      textOf(label) + (attributes.includes('aria-current="page"') ? ' (current)' : '')
  )
}

/**
 * The link whose tag has an attribute, from the page rendered by the server.
 */
function linkWith(html: string, attribute: string) {
  return [...html.matchAll(/<a([^>]*)>([\s\S]*?)<\/a>/g)].find(([, attributes]) =>
    attributes.includes(attribute)
  )
}

test.group('Photos: interface', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('GAL-1 the server renders the photos under the title of their month, in the language of the user', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ timezone: 'America/Los_Angeles' }).create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const [december, first, second, february] = [
      await storePhoto(vivarium, { takenOn: day('2025-12-31') }),
      await storePhoto(vivarium, { takenOn: day('2026-02-01'), caption: 'Moss' }),
      await storePhoto(vivarium, { takenOn: day('2026-02-01') }),
      await storePhoto(vivarium, { takenOn: day('2026-02-28') }),
    ]
    const hidden = await storePhoto(vivarium, { takenOn: day('2026-03-01'), inGallery: false })
    const photos = [[february.id, second.id, first.id], [december.id]]

    const english = await visit(client, user, vivarium, '/photos')
    assert.deepEqual(monthsOf(english), [
      { title: 'February 2026', photos: photos[0] },
      { title: 'December 2025', photos: photos[1] },
    ])
    const html = renderedPage(english)
    assert.notInclude(html, hidden.id)
    assert.include(linkWith(html, `data-photo="${first.id}"`)![1], 'aria-label="Moss"')
    assert.match(linkWith(html, `data-photo="${december.id}"`)![1], /aria-label="[^"]*31[^"]*2025"/)

    await user.merge({ locale: 'fr' }).save()
    assert.deepEqual(monthsOf(await visit(client, user, vivarium, '/photos')), [
      { title: 'Février 2026', photos: photos[0] },
      { title: 'Décembre 2025', photos: photos[1] },
    ])
  })

  test('GAL-1 only the cover has the "Cover" label', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const cover = await storeCover(vivarium)
    const other = await storePhoto(vivarium)

    const html = renderedPage(await visit(client, user, vivarium, '/photos'))

    assert.equal(textOf(linkWith(html, `data-photo="${cover.id}"`)![2]), 'Cover')
    assert.equal(textOf(linkWith(html, `data-photo="${other.id}"`)![2]), '')
  })

  test('GAL-3 the tabs are only there with a hidden photo, or on the tab of the hidden ones', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    await storePhoto(vivarium)
    const tabs = async (path: string) => tabsOf(await visit(client, user, vivarium, path))

    assert.isNull(await tabs('/photos'))
    assert.deepEqual(await tabs('/photos?tab=hidden'), ['Gallery', 'Hidden (current)'])
    await storePhoto(vivarium, { inGallery: false })
    assert.deepEqual(await tabs('/photos'), ['Gallery (current)', 'Hidden'])
    assert.deepEqual(await tabs('/photos?tab=hidden'), ['Gallery', 'Hidden (current)'])
  })

  test('GAL-5 the tank of the dashboard is a link to the photos, with and without a cover, archived included', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const assertLink = async (state: string) => {
      const html = renderedPage(await visit(client, user, vivarium, ''))
      const link = linkWith(html, 'aria-label="See the photos of the tank"')
      assert.exists(link, state)
      assert.include(link![1], `href="/vivariums/${vivarium.id}/photos"`, state)
      assert.include(link![2], 'data-tank', state)
    }

    await assertLink('without cover')
    await storeCover(vivarium)
    await assertLink('with a cover')
    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    await assertLink('archived')
  })

  test('GAL-6 each empty state has its text, and photos are not added to an archived vivarium', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const stateOf = async (path = '/photos') => {
      const page = await visit(client, user, vivarium, path)
      const html = renderedPage(page)
      const title = html.match(/data-slot="empty-title"[^>]*>([\s\S]*?)<\/div>/)
      return {
        text: title && textOf(title[1]),
        // In the header, then in the empty state
        add: renderedButtons(page).filter((button) => button === 'Add photos').length,
      }
    }

    assert.deepEqual(await stateOf(), { text: 'No photo of this tank', add: 2 })
    assert.deepEqual(await stateOf('/photos?tab=hidden'), { text: 'No hidden photo', add: 1 })
    const photo = await storePhoto(vivarium, { inGallery: false })
    assert.deepEqual(await stateOf(), { text: 'No photo in the gallery', add: 2 })
    assert.deepEqual(await stateOf('/photos?tab=hidden'), { text: null, add: 1 })

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    assert.deepEqual(await stateOf(), { text: 'No photo in the gallery', add: 0 })
    await photo.delete()
    assert.deepEqual(await stateOf(), { text: 'No photo of this tank', add: 0 })
    await storePhoto(vivarium)
    assert.deepEqual(await stateOf(), { text: null, add: 0 })
  })

  test('GAL-7 the hint on the cover is shown on the gallery, not on the hidden photos', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const member = await memberOf(vivarium)
    await storePhoto(vivarium)
    await storePhoto(vivarium, { inGallery: false })
    const textFor = async (viewer: User, path = '/photos') =>
      textOf(renderedPage(await visit(client, viewer, vivarium, path)))

    assert.include(await textFor(user), HINT)
    assert.notInclude(await textFor(user, '/photos?tab=hidden'), HINT)
    assert.notInclude(await textFor(member), HINT)
    await storeCover(vivarium)
    assert.notInclude(await textFor(user), HINT)
  })

  test('GAL-27 General shows the cover, its actions and the link to the photos, or the drawing and the link', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const sectionOf = async () => {
      const html = renderedPage(await visit(client, user, vivarium, '/edit'))
      assert.notInclude(html, 'type="file"')
      const section = html.slice(html.indexOf('data-cover'))
      const link = [...section.matchAll(/<a([^>]*)>([\s\S]*?)<\/a>/g)].find(
        ([, , label]) => textOf(label) === 'Choose in Photos'
      )
      assert.include(link?.[1], `href="/vivariums/${vivarium.id}/photos"`)
      return {
        picture: section.match(/<img[^>]*>/)![0],
        actions: [...section.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)]
          .map(([, label]) => textOf(label))
          .filter((label) => ['Adjust framing', 'Back to the drawing'].includes(label)),
      }
    }

    const without = await sectionOf()
    assert.include(without.picture, '.svg')
    assert.deepEqual(without.actions, [])

    const cover = await storeCover(vivarium, FRAMING)
    const covered = await sectionOf()
    assert.include(covered.picture, `/vivariums/${vivarium.id}/photos/${cover.id}/image`)
    assert.match(covered.picture, /left:\s*-?[\d.]+%/)
    assert.deepEqual(covered.actions, ['Adjust framing', 'Back to the drawing'])
  })
})
