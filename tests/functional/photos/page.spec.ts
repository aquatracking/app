import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { randomUUID } from 'node:crypto'
import type Photo from '#models/photo'
import type User from '#models/user'
import type PhotoTransformer from '#transformers/photo_transformer'
import type { InferData } from '@adonisjs/core/types/transformers'
import type Vivarium from '#models/vivarium'
import type { ApiClient } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { PHOTOS_PER_BATCH } from '#services/photo_service'
import { UserFactory } from '#database/factories/user_factory'
import { PhotoFactory } from '#database/factories/photo_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { memberOf } from '#tests/helpers/activity'
import { sidebarSections } from '#tests/helpers/vivariums'
import { renderedPage } from '#tests/helpers/responses'
import { storePhoto } from '#tests/helpers/photos'

type PhotoProps = InferData<PhotoTransformer>

interface PageProps {
  tab: string
  hasHidden: boolean
  coverHint: boolean
  photos: { data: PhotoProps[] }
  photo: PhotoProps | null
  neighbours: { previousId: string | null; nextId: string | null } | null
}

const day = (date: string) => DateTime.fromISO(date, { zone: 'utc' })

async function pageOf(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  qs: Record<string, string> = {}
) {
  const response = await client
    .get(`/vivariums/${vivarium.id}/photos`)
    .qs(qs)
    .withInertia()
    .loginAs(user)
  response.assertStatus(200)
  return response.inertiaProps as unknown as PageProps
}

/**
 * The batch that starts "after", as the grid asks for it: its photos, and
 * where the next one starts.
 */
async function batchOf(client: ApiClient, user: User, vivarium: Vivarium, after?: string) {
  const response = await client
    .get(`/vivariums/${vivarium.id}/photos`)
    .qs(after ? { after } : {})
    .withInertia()
    .header('x-inertia-partial-component', 'photos/index')
    .header('x-inertia-partial-data', 'photos')
    .loginAs(user)
  response.assertStatus(200)
  const { props, scrollProps } = response.body() as {
    props: PageProps
    scrollProps: { photos: { pageName: string; nextPage: string | null } }
  }
  return { props, ids: idsOf(props.photos.data), next: scrollProps.photos.nextPage }
}

const idsOf = (photos: { id: string }[]) => photos.map(({ id }) => id)

test.group('Photos: page', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('GAL-1 the page gives the photos of the gallery from the most recent day to the oldest, the last one sent first on the same day, without the hidden ones', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const first = await storePhoto(vivarium, { takenOn: day('2026-03-31'), caption: 'Moss' })
    const oldest = await storePhoto(vivarium, { takenOn: day('2025-12-31') })
    const second = await storePhoto(vivarium, { takenOn: day('2026-03-31') })
    await storePhoto(vivarium, { takenOn: day('2026-02-01'), inGallery: false })
    const latest = await storePhoto(vivarium, { takenOn: day('2026-04-01') })

    const html = await client.get(`/vivariums/${vivarium.id}/photos`).loginAs(user)
    const page = await pageOf(client, user, vivarium)

    html.assertStatus(200)
    assert.match(renderedPage(html), /<h1[^>]*>\s*Photos\s*<\/h1>/)
    assert.deepEqual(idsOf(page.photos.data), idsOf([latest, second, first, oldest]))
    /**
     * The day as stored, whatever the time zone: the month titles depend
     * on it alone.
     */
    assert.deepEqual(
      page.photos.data.map(({ takenOn }) => takenOn),
      ['2026-04-01', '2026-03-31', '2026-03-31', '2025-12-31']
    )
    assert.deepInclude(page.photos.data[2], {
      caption: 'Moss',
      inGallery: true,
      isCover: false,
      imageUrl: `/vivariums/${vivarium.id}/photos/${first.id}/image`,
      thumbnailUrl: `/vivariums/${vivarium.id}/photos/${first.id}/thumbnail`,
    })
  })

  test('GAL-2 beyond 60 photos, the rest comes by batches, without repeating nor skipping one, even when photos are added and deleted meanwhile', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    /**
     * Several photos a day, so that batches end in the middle of one.
     */
    const photos = await PhotoFactory.merge(
      Array.from({ length: 2 * PHOTOS_PER_BATCH + 5 }, (_, index) => ({
        vivariumId: vivarium.id,
        takenOn: day('2026-01-01').plus({ days: Math.floor(index / 7) }),
      }))
    ).createMany(2 * PHOTOS_PER_BATCH + 5)
    const expected = idsOf(photos).reverse()
    assert.equal(PHOTOS_PER_BATCH, 60)

    const first = await batchOf(client, user, vivarium)
    assert.deepEqual(first.ids, expected.slice(0, 60))
    assert.notProperty(first.props, 'photo')

    /**
     * One more at the start, one less among those received (the last one,
     * where the batch ended), and one less further.
     */
    await storePhoto(vivarium, { takenOn: day('2026-12-01') })
    await photos.find(({ id }) => id === expected[59])!.delete()
    await photos.find(({ id }) => id === expected[70])!.delete()

    const second = await batchOf(client, user, vivarium, first.next!)
    const third = await batchOf(client, user, vivarium, second.next!)

    assert.deepEqual(
      [...second.ids, ...third.ids],
      expected.slice(60).filter((id) => id !== expected[70])
    )
    assert.lengthOf(second.ids, 60)
    assert.isNull(third.next)
  })

  test('GAL-2 a batch of exactly 60 photos has no next one, and an unknown start gives the first batch', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    await PhotoFactory.merge({ vivariumId: vivarium.id }).createMany(60)

    for (const after of [undefined, 'nowhere', '2026-02-30_x', `2026-01-01_${'x'.repeat(36)}`]) {
      const { ids, next } = await batchOf(client, user, vivarium, after)
      assert.lengthOf(ids, 60, after)
      assert.isNull(next, after)
    }
  })

  test('GAL-3 "?tab=hidden" gives the hidden photos, to the owner and to a member, and the page tells whether there are any', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const member = await memberOf(vivarium)
    const shown = await storePhoto(vivarium)
    const without = await pageOf(client, user, vivarium)
    assert.isFalse(without.hasHidden)
    const hidden = await storePhoto(vivarium, { inGallery: false })

    for (const viewer of [user, member]) {
      const gallery = await pageOf(client, viewer, vivarium)
      const page = await pageOf(client, viewer, vivarium, { tab: 'hidden' })

      assert.deepEqual([gallery.tab, gallery.hasHidden], ['gallery', true])
      assert.deepEqual(idsOf(gallery.photos.data), [shown.id])
      assert.deepEqual([page.tab, page.hasHidden], ['hidden', true])
      assert.deepEqual(idsOf(page.photos.data), [hidden.id])
    }
    const unknown = await pageOf(client, user, vivarium, { tab: 'other' })
    assert.equal(unknown.tab, 'gallery')
  })

  test('GAL-4 "Photos" is between Population and Settings in the sidebar, active on its page', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()

    const page = await client.get(`/vivariums/${vivarium.id}/photos`).loginAs(user)

    assert.deepEqual(sidebarSections(renderedPage(page), vivarium).slice(-3), [
      'Population',
      'Photos active',
      'Settings',
    ])
  })

  test('GAL-7 the hint on the cover is given to the owner of a gallery with photos and without cover only', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const member = await memberOf(vivarium)
    const hintFor = async (viewer: User) => {
      const { coverHint } = await pageOf(client, viewer, vivarium)
      return coverHint
    }

    assert.isFalse(await hintFor(user), 'without photo')
    await storePhoto(vivarium, { inGallery: false })
    assert.isFalse(await hintFor(user), 'with a hidden photo')
    const photo = await storePhoto(vivarium)
    assert.isTrue(await hintFor(user), 'without cover')
    assert.isFalse(await hintFor(member), 'for a member')
    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    assert.isFalse(await hintFor(user), 'archived')
    await vivarium.merge({ archivedAt: null }).save()
    await photo.merge({ isCover: true }).save()
    assert.isFalse(await hintFor(user), 'with a cover')
  })
})

test.group('Photos: full screen', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('GAL-8 "?photo=" gives the photo and those before and after it in its tab, beyond the first batch and after a change of date', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const [first, , last] = await PhotoFactory.merge(
      ['2026-01-01', '2026-01-02', '2026-01-02'].map((date) => ({
        vivariumId: vivarium.id,
        takenOn: day(date),
        caption: `On ${date}`,
      }))
    ).createMany(3)
    const recent = await PhotoFactory.merge({
      vivariumId: vivarium.id,
      takenOn: day('2026-02-01'),
    }).createMany(PHOTOS_PER_BATCH)
    await storePhoto(vivarium, { takenOn: day('2026-01-02'), inGallery: false })
    const [, middle] = await vivarium.related('photos').query().orderBy('id').limit(2)
    const shown = (photo: Photo) => pageOf(client, user, vivarium, { photo: photo.id })

    const page = await shown(middle)
    assert.deepInclude(page.photo, {
      id: middle.id,
      takenOn: '2026-01-02',
      caption: 'On 2026-01-02',
    })
    assert.notInclude(idsOf(page.photos.data), middle.id)
    assert.deepEqual(page.neighbours, { previousId: last.id, nextId: first.id })
    const neighboursOf = async (photo: Photo) => {
      const { neighbours } = await shown(photo)
      return neighbours
    }
    assert.deepEqual(await neighboursOf(first), { previousId: middle.id, nextId: null })
    assert.deepEqual(await neighboursOf(last), {
      previousId: recent[0].id,
      nextId: middle.id,
    })
    assert.deepEqual(await neighboursOf(recent.at(-1)!), {
      previousId: null,
      nextId: recent.at(-2)!.id,
    })

    await middle.merge({ takenOn: day('2025-01-01') }).save()
    assert.deepEqual(await neighboursOf(middle), { previousId: first.id, nextId: null })
  })

  test('GAL-8 a partial visit gives the photo without the grid', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const photo = await storePhoto(vivarium)

    const response = await client
      .get(`/vivariums/${vivarium.id}/photos`)
      .qs({ photo: photo.id })
      .withInertia()
      .header('x-inertia-partial-component', 'photos/index')
      .header('x-inertia-partial-data', 'tab,photo,neighbours')
      .loginAs(user)

    const props = response.inertiaProps as unknown as PageProps
    assert.equal(props.photo?.id, photo.id)
    assert.deepEqual(props.neighbours, { previousId: null, nextId: null })
    assert.notProperty(props, 'photos')
  })

  test('GAL-9 "?photo=" of a hidden photo opens the tab of the hidden ones', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    await storePhoto(vivarium)
    const hidden = await storePhoto(vivarium, { inGallery: false })

    const page = await pageOf(client, user, vivarium, { photo: hidden.id })

    assert.equal(page.tab, 'hidden')
    assert.equal(page.photo?.id, hidden.id)
    assert.deepEqual(idsOf(page.photos.data), [hidden.id])
    assert.deepEqual(page.neighbours, { previousId: null, nextId: null })
  })

  test('GAL-9 a photo that does not exist, of another vivarium or that is not an id shows the grid with a notification', async ({
    client,
  }) => {
    const user = await UserFactory.create()
    const [vivarium, other] = await VivariumFactory.merge({ userId: user.id }).createMany(2)
    const foreign = await storePhoto(other)
    const url = `/vivariums/${vivarium.id}/photos`

    for (const [qs, location] of [
      [{ photo: randomUUID() }, url],
      [{ photo: foreign.id }, url],
      [{ photo: 'latest' }, url],
      [{ photo: '' }, url],
      [{ photo: 'latest', tab: 'hidden' }, `${url}?tab=hidden`],
    ] as const) {
      const response = await client.get(url).qs(qs).withInertia().loginAs(user).redirects(0)

      response.assertHeader('location', location)
      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'This photo no longer exists.',
      })
    }
  })

  test('GAL-10 the author is given on a shared vivarium and for the photo of someone else, not to the owner alone for theirs', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ firstName: 'Marie', lastName: 'Curie' }).create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const own = await storePhoto(vivarium, { authorId: user.id })
    const authorOf = async ({ id }: Photo, viewer = user) => {
      const { photo } = await pageOf(client, viewer, vivarium, { photo: id })
      return photo!.author
    }

    assert.isNull(await authorOf(own))

    const member = await memberOf(vivarium)
    await member.merge({ firstName: 'Pierre', lastName: 'Curie' }).save()
    const theirs = await storePhoto(vivarium, { authorId: member.id })
    for (const viewer of [user, member]) {
      assert.deepEqual(await authorOf(own, viewer), { name: 'Marie Curie' })
      assert.deepEqual(await authorOf(theirs, viewer), { name: 'Pierre Curie' })
    }

    await vivarium.related('members').query().delete()
    assert.isNull(await authorOf(own))
    assert.deepEqual(await authorOf(theirs), { name: 'Pierre Curie' })

    await member.delete()
    assert.deepEqual(await authorOf(theirs), { name: null })
  })
})
