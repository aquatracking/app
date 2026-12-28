import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { randomUUID } from 'node:crypto'
import Photo from '#models/photo'
import db from '@adonisjs/lucid/services/db'
import type Vivarium from '#models/vivarium'
import type { ApiResponse } from '@japa/api-client'
import drive from '@adonisjs/drive/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { memberOf } from '#tests/helpers/activity'
import { vivariumTracking } from '#tests/helpers/measures'
import { countQueries } from '#tests/helpers/schedule'
import { type ItemProps, storePlanned } from '#tests/helpers/routine'
import { fieldErrors } from '#tests/helpers/responses'
import { waitForLockWaiters } from '#tests/helpers/locks'
import { sendDuringArchiving } from '#tests/helpers/vivariums'
import {
  changePhoto,
  filesOf,
  FRAMING,
  photosOf,
  sendPhoto,
  storeCover,
  storePhoto,
  webp,
  writeFiles,
} from '#tests/helpers/photos'

const ARCHIVED = {
  type: 'error',
  message: 'This tank is archived: unarchive it to change it.',
}
const OWNER_ONLY = { type: 'error', message: 'Reserved to the owner of the tank.' }
const HIDDEN = {
  type: 'error',
  message: 'This photo is hidden: put it back in the gallery first.',
}
const FRAME = { x: 0.5, y: 0.5, height: 0.8 }

type Action = 'update' | 'hide' | 'restore' | 'delete' | 'choose' | 'remove' | 'frame'
type Write = [method: 'put' | 'delete', path: string, body: Record<string, unknown>]

/**
 * Every write on a photo that exists, with values that would change it.
 */
function writesOn(photoId: string): Record<Action, Write> {
  return {
    update: ['put', `/photos/${photoId}`, { takenOn: '2025-05-05', caption: 'Changed' }],
    hide: ['put', `/photos/${photoId}/gallery`, { inGallery: false }],
    restore: ['put', `/photos/${photoId}/gallery`, { inGallery: true }],
    delete: ['delete', `/photos/${photoId}`, {}],
    choose: ['put', '/cover', { photoId }],
    remove: ['delete', '/cover', {}],
    frame: ['put', `/photos/${photoId}/framing`, FRAME],
  }
}

/**
 * The photos as in the database, to compare them before and after.
 */
async function rowsOf(vivarium: Vivarium) {
  const photos = await photosOf(vivarium)
  return photos.map((photo) => photo.serialize())
}

async function coversOf(vivarium: Vivarium) {
  const photos = await photosOf(vivarium)
  return photos.filter(({ isCover }) => isCover).map(({ id }) => id)
}

test.group('Photos: manage', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })

  test('GAL-18 a member changes the date and the caption of a photo, which keeps its author and moves in the gallery', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const member = await memberOf(vivarium)
    const photo = await storePhoto(vivarium, {
      authorId: user.id,
      takenOn: DateTime.fromISO('2026-03-01'),
    })
    const other = await storePhoto(vivarium, { takenOn: DateTime.fromISO('2026-02-01') })
    const url = `/vivariums/${vivarium.id}/photos`

    const response = await changePhoto(client, member, vivarium, 'put', `/photos/${photo.id}`, {
      takenOn: '2026-01-01',
      caption: '  Moss ',
    })

    response.assertHeader('location', `${url}?photo=${photo.id}`)
    response.assertFlashMessage('notification', { type: 'success', message: 'Photo saved.' })
    await photo.refresh()
    assert.equal(photo.takenOn.toISODate(), '2026-01-01')
    assert.deepInclude(photo.serialize(), { caption: 'Moss', authorId: user.id })
    const page = await client.get(url).withInertia().loginAs(user)
    assert.deepEqual(
      (page.inertiaProps.photos as { data: { id: string }[] }).data.map(({ id }) => id),
      [other.id, photo.id]
    )

    await changePhoto(client, user, vivarium, 'put', `/photos/${photo.id}`, {
      takenOn: '2026-01-01',
      caption: '',
    })
    await photo.refresh()
    assert.isNull(photo.caption)
  })

  test('GAL-18 a stored date that became future is accepted unchanged, another future one is refused', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ timezone: 'Pacific/Honolulu' }).create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const tomorrow = DateTime.now().setZone(user.timezone).plus({ days: 1 })
    const photo = await storePhoto(vivarium, {
      takenOn: DateTime.fromISO(tomorrow.toISODate()!, { zone: 'utc' }),
    })
    const save = (takenOn: string, caption: string) =>
      changePhoto(client, user, vivarium, 'put', `/photos/${photo.id}`, { takenOn, caption })

    await save(tomorrow.toISODate()!, 'Kept')
    await photo.refresh()
    assert.equal(photo.caption, 'Kept')

    const refused = await save(tomorrow.plus({ days: 1 }).toISODate()!, 'Refused')
    assert.lengthOf(fieldErrors(refused, 'takenOn'), 1)
    await photo.refresh()
    assert.equal(photo.caption, 'Kept')
  })

  test('GAL-19 hiding a photo takes it out of the gallery without deleting it, restoring it puts it back at its date', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const days = ['2026-01-01', '2026-01-02', '2026-01-03']
    const [first, photo, last] = await Promise.all(
      days.map((date) => storePhoto(vivarium, { takenOn: DateTime.fromISO(date) }))
    )
    await writeFiles(photo)
    const url = `/vivariums/${vivarium.id}/photos`
    const gallery = async () => {
      const page = await client.get(url).withInertia().loginAs(user)
      return (page.inertiaProps.photos as { data: { id: string }[] }).data.map(({ id }) => id)
    }
    const writes = writesOn(photo.id)

    /**
     * Asking for the state it already has changes nothing.
     */
    for (let time = 0; time < 2; time++) {
      const hiding = await changePhoto(client, user, vivarium, ...writes.hide)
      hiding.assertHeader('location', url)
      hiding.assertFlashMessage('notification', { type: 'success', message: 'Photo hidden.' })
      assert.deepEqual(await gallery(), [last.id, first.id])
    }
    assert.lengthOf(await photosOf(vivarium), 3)
    assert.lengthOf(await filesOf(vivarium), 2)

    for (let time = 0; time < 2; time++) {
      const restoring = await changePhoto(client, user, vivarium, ...writes.restore)
      restoring.assertHeader('location', `${url}?tab=hidden`)
      assert.deepEqual(await gallery(), [last.id, photo.id, first.id])
    }
  })

  test('GAL-20 deleting a photo deletes its row and its two files, and no other photo', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const kept = await writeFiles(await storePhoto(vivarium))
    const photo = await writeFiles(await storePhoto(vivarium))

    const response = await changePhoto(client, user, vivarium, 'delete', `/photos/${photo.id}`)

    response.assertHeader('location', `/vivariums/${vivarium.id}/photos`)
    response.assertFlashMessage('notification', { type: 'success', message: 'Photo deleted.' })
    const photos = await photosOf(vivarium)
    assert.deepEqual(
      photos.map(({ id }) => id),
      [kept.id]
    )
    assert.deepEqual(await filesOf(vivarium), [kept.thumbnailPath, kept.imagePath])
  })

  test('GAL-20 a photo without thumbnail, or without any file, is deleted too', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const migrated = await storePhoto(vivarium)
    await drive.use('vivariums').put(migrated.imagePath, await webp())
    const lost = await storePhoto(vivarium, { inGallery: false })

    for (const { id } of [migrated, lost]) {
      const response = await changePhoto(client, user, vivarium, 'delete', `/photos/${id}`)
      response.assertFlashMessage('notification', { type: 'success', message: 'Photo deleted.' })
    }

    assert.isEmpty(await photosOf(vivarium))
    assert.isEmpty(await filesOf(vivarium))
  })

  test('GAL-21 the owner who hides or deletes the cover leaves the vivarium without one, and restoring it does not bring it back', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    await storePhoto(vivarium)
    const cover = await storeCover(vivarium, FRAMING)
    const writes = writesOn(cover.id)
    const shown = async () => {
      const page = await client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)
      const { imageUrl, framing } = page.inertiaProps.vivarium as Record<string, unknown>
      return { imageUrl, framing }
    }
    const drawing = { imageUrl: null, framing: null }
    assert.notDeepEqual(await shown(), drawing)

    await changePhoto(client, user, vivarium, ...writes.hide)
    assert.deepEqual(await shown(), drawing)
    await changePhoto(client, user, vivarium, ...writes.restore)
    assert.deepEqual(await shown(), drawing)
    await cover.refresh()
    assert.deepInclude(cover.serialize(), { inGallery: true, isCover: false, ...FRAMING })

    await cover.merge({ isCover: true }).save()
    await changePhoto(client, user, vivarium, ...writes.delete)
    assert.deepEqual(await shown(), drawing)
    assert.lengthOf(await photosOf(vivarium), 1)
  })
})

test.group('Photos: cover', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })

  test('GAL-22 choosing a cover replaces the previous one, which stays in the gallery and finds its framing again', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const previous = await storeCover(vivarium, FRAMING)
    const photo = await storePhoto(vivarium)

    /**
     * Twice: choosing the current cover changes nothing.
     */
    for (let time = 0; time < 2; time++) {
      const response = await changePhoto(client, user, vivarium, ...writesOn(photo.id).choose)
      response.assertHeader('location', `/vivariums/${vivarium.id}/photos?photo=${photo.id}`)
      assert.deepEqual(await coversOf(vivarium), [photo.id])
    }
    await previous.refresh()
    assert.deepInclude(previous.serialize(), { inGallery: true, ...FRAMING })

    await changePhoto(client, user, vivarium, ...writesOn(previous.id).choose)
    await previous.refresh()
    assert.deepEqual(await coversOf(vivarium), [previous.id])
    assert.deepInclude(previous.serialize(), FRAMING)
  })

  test('GAL-23 going back to the drawing leaves the photo in the gallery with its framing, and succeeds without cover', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const cover = await writeFiles(await storeCover(vivarium, FRAMING))
    const url = `/vivariums/${vivarium.id}`

    for (const [from, location] of [
      [{ from: 'settings', tab: 'general' }, `${url}/edit`],
      [{ from: 'photos', photo: cover.id }, `${url}/photos?photo=${cover.id}`],
      [{}, `${url}/photos`],
    ] as const) {
      const response = await changePhoto(client, user, vivarium, 'delete', '/cover', from)

      response.assertHeader('location', location)
      assert.isNull(response.flashMessage('errorsBag') ?? null)
      await cover.refresh()
      assert.deepInclude(cover.serialize(), { inGallery: true, isCover: false, ...FRAMING })
    }
    assert.lengthOf(await filesOf(vivarium), 2)
  })

  test('GAL-24 a hidden photo cannot be chosen as the cover', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const cover = await storeCover(vivarium)
    const hidden = await storePhoto(vivarium, { inGallery: false })

    const response = await changePhoto(client, user, vivarium, ...writesOn(hidden.id).choose)

    response.assertFlashMessage('notification', HIDDEN)
    assert.deepEqual(await coversOf(vivarium), [cover.id])
  })

  test('GAL-26 every page receives the address and the framing of the cover, without a query per vivarium', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const add = async (archived: boolean) => {
      const { vivarium } = await vivariumTracking(['ph'], user)
      await vivarium.merge({ archivedAt: archived ? DateTime.now() : null }).save()
      await storePhoto(vivarium)
      const cover = await storeCover(vivarium, FRAMING)
      await storePlanned(vivarium, { category: 'pruning' }, '2020-01-01')
      return { vivarium, cover }
    }
    const inService = await add(false)
    const archived = await add(true)
    const url = `/vivariums/${inService.vivarium.id}`
    const lists = ['/', '/vivariums/archived', '/agenda']
    const pages = ['', '/edit', '/photos', '/activity', '/population', '/todo', '/members']
    pages.push('/devices', '/tracked-measures', '/charts/ph')
    const paths = [...lists, ...pages.map((page) => `${url}${page}`)]
    const visit = (path: string) => client.get(path).withInertia().loginAs(user)
    const queries = async () => {
      const counts: Record<string, number> = {}
      for (const path of paths) {
        counts[path] = await countQueries(() => visit(path))
      }
      return counts
    }
    /**
     * The first request also records the last activity of the user.
     */
    await visit('/')
    const withOne = await queries()
    for (let index = 0; index < 3; index++) {
      await add(false)
      await add(true)
    }
    assert.deepEqual(await queries(), withOne)

    const addressed = ({ vivarium, cover }: typeof inService) => ({
      imageUrl: `/vivariums/${vivarium.id}/photos/${cover.id}/image`,
      framing: { x: 0.4, y: 0.6, height: 0.5, photoRatio: 1.5 },
    })
    type Props = Record<string, { id: string }[] & { id: string }>
    for (const path of paths) {
      const response = await visit(path)
      response.assertStatus(200)
      const props = response.inertiaProps as unknown as Props
      assert.lengthOf(props.navigationVivariums, 4, path)
      assert.deepInclude(
        props.navigationVivariums.find(({ id }) => id === inService.vivarium.id),
        addressed(inService),
        path
      )
      if (path.startsWith(url)) {
        assert.deepInclude(props.vivarium, addressed(inService), path)
      }
    }
    const home = await visit('/')
    const old = await visit('/vivariums/archived')
    for (const [list, expected] of [
      [(home.inertiaProps as unknown as Props).vivariums, inService],
      [(old.inertiaProps as unknown as Props).vivariums, archived],
    ] as const) {
      assert.lengthOf(list, 4)
      assert.deepInclude(
        list.find(({ id }) => id === expected.vivarium.id),
        addressed(expected)
      )
    }
    const agenda = await visit('/agenda')
    const lines = (agenda.inertiaProps as unknown as { agendaDue: ItemProps[] }).agendaDue
    const line = lines.find(({ kind, vivarium }) => {
      return kind === 'planned' && vivarium.id === inService.vivarium.id
    })
    assert.deepInclude(line?.vivarium, addressed(inService))
  })
})

test.group('Photos: access', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })

  test('GAL-28 a user who is neither owner nor member receives 404 on every route of the photos', async ({
    client,
    assert,
  }) => {
    const [user, stranger] = await UserFactory.createMany(2)
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const cover = await writeFiles(await storeCover(vivarium, FRAMING))
    const before = await rowsOf(vivarium)
    const url = `/vivariums/${vivarium.id}/photos`

    for (const path of [url, `${url}/${cover.id}/image`, `${url}/${cover.id}/thumbnail`]) {
      const response = await client.get(path).loginAs(stranger)
      response.assertStatus(404)
    }
    const added = await sendPhoto(client, stranger, vivarium, await webp())
    added.assertStatus(404)
    for (const [name, write] of Object.entries(writesOn(cover.id))) {
      const response = await changePhoto(client, stranger, vivarium, ...write)
      assert.equal(response.status(), 404, name)
    }

    assert.deepEqual(await rowsOf(vivarium), before)
    assert.lengthOf(await filesOf(vivarium), 2)
  })

  test('GAL-28 a photo of another vivarium of the same owner is answered 404, and is neither changed nor deleted', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const [vivarium, other] = await VivariumFactory.merge({ userId: user.id }).createMany(2)
    const own = await storeCover(vivarium)
    const foreign = await writeFiles(await storeCover(other, FRAMING))
    const before = await rowsOf(other)
    const { update, hide, restore, delete: remove, choose, frame } = writesOn(foreign.id)

    for (const kind of ['image', 'thumbnail']) {
      const file = await client
        .get(`/vivariums/${vivarium.id}/photos/${foreign.id}/${kind}`)
        .loginAs(user)
      file.assertStatus(404)
    }
    for (const write of [update, hide, restore, remove, choose]) {
      const response = await changePhoto(client, user, vivarium, ...write)
      assert.equal(response.status(), 404, write.join(' '))
    }
    const framing = await changePhoto(client, user, vivarium, ...frame)
    framing.assertFlashMessage('notification', {
      type: 'error',
      message: 'The photo has changed: adjust the framing again.',
    })
    const unknown = await changePhoto(client, user, vivarium, ...writesOn(randomUUID()).choose)
    unknown.assertStatus(404)

    assert.deepEqual(await rowsOf(other), before)
    assert.lengthOf(await filesOf(other), 2)
    assert.deepEqual(await coversOf(vivarium), [own.id])
  })

  test('GAL-29 a member changes, hides, restores and deletes the photo of someone else, and changes the date and the caption of the cover', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const member = await memberOf(vivarium)
    const photo = await storePhoto(vivarium, { authorId: user.id })
    const cover = await storeCover(vivarium, { authorId: user.id })
    const { update, hide, restore, delete: remove } = writesOn(photo.id)

    await changePhoto(client, member, vivarium, ...update)
    await photo.refresh()
    assert.equal(photo.caption, 'Changed')
    await changePhoto(client, member, vivarium, ...hide)
    await photo.refresh()
    assert.isFalse(photo.inGallery)
    await changePhoto(client, member, vivarium, ...restore)
    await photo.refresh()
    assert.isTrue(photo.inGallery)
    await changePhoto(client, member, vivarium, ...remove)
    assert.isNull(await Photo.find(photo.id))

    await changePhoto(client, member, vivarium, ...writesOn(cover.id).update)
    await cover.refresh()
    assert.equal(cover.takenOn.toISODate(), '2025-05-05')
    assert.deepInclude(cover.serialize(), {
      caption: 'Changed',
      isCover: true,
      authorId: user.id,
    })
  })

  test('GAL-29 choosing, removing, framing, hiding or deleting the cover is refused to a member', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const member = await memberOf(vivarium)
    const cover = await writeFiles(await storeCover(vivarium, FRAMING))
    const photo = await storePhoto(vivarium)
    const before = await rowsOf(vivarium)
    const { hide, delete: deletion, remove, frame } = writesOn(cover.id)

    for (const write of [writesOn(photo.id).choose, remove, frame, hide, deletion]) {
      const response = await changePhoto(client, member, vivarium, ...write)
      response.assertFlashMessage('notification', OWNER_ONLY)
    }

    assert.deepEqual(await rowsOf(vivarium), before)
    assert.lengthOf(await filesOf(vivarium), 2)
  })

  test('GAL-31 an archived vivarium keeps its photos readable and refuses every change', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({
      userId: user.id,
      archivedAt: DateTime.now(),
    }).create()
    const member = await memberOf(vivarium)
    const cover = await writeFiles(await storeCover(vivarium, FRAMING))
    const photo = await storePhoto(vivarium)
    const hidden = await storePhoto(vivarium, { inGallery: false })
    const before = await rowsOf(vivarium)
    const { update, hide, delete: deletion, remove, frame } = writesOn(cover.id)
    const reserved = [writesOn(photo.id).choose, remove, frame]
    const url = `/vivariums/${vivarium.id}/photos`

    for (const viewer of [user, member]) {
      const page = await client.get(url).withInertia().loginAs(viewer)
      page.assertStatus(200)
      const file = await client.get(`${url}/${cover.id}/image`).loginAs(viewer)
      file.assertStatus(200)

      const added = await sendPhoto(client, viewer, vivarium, await webp())
      added.assertStatus(403)
      added.assertBodyContains({ message: ARCHIVED.message })
      for (const write of [update, hide, deletion, writesOn(hidden.id).restore]) {
        const response = await changePhoto(client, viewer, vivarium, ...write)
        response.assertFlashMessage('notification', ARCHIVED)
      }
      for (const write of reserved) {
        const response = await changePhoto(client, viewer, vivarium, ...write)
        response.assertFlashMessage('notification', viewer === user ? ARCHIVED : OWNER_ONLY)
      }
    }

    assert.deepEqual(await rowsOf(vivarium), before)
    assert.lengthOf(await filesOf(vivarium), 2)
  })

  test('GAL-32 the photo and its thumbnail are served with a private cache, hidden ones included, to the owner and to a member', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const member = await memberOf(vivarium)
    const photo = await writeFiles(await storePhoto(vivarium, { inGallery: false }))
    const disk = drive.use('vivariums')

    for (const viewer of [user, member]) {
      for (const [kind, path] of [
        ['image', photo.imagePath],
        ['thumbnail', photo.thumbnailPath],
      ]) {
        const response = await client
          .get(`/vivariums/${vivarium.id}/photos/${photo.id}/${kind}`)
          .loginAs(viewer)

        response.assertStatus(200)
        response.assertHeader('content-type', 'image/webp')
        response.assertHeader('cache-control', 'private, max-age=31536000, immutable')
        assert.isTrue(Buffer.from(await disk.getBytes(path)).equals(response.body()), kind)
      }
    }
  })

  test('GAL-32 the photo stands for a missing thumbnail; without either, 404, and the pages are shown', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const photo = await storeCover(vivarium)
    const url = `/vivariums/${vivarium.id}/photos`
    const contents = await webp()
    await drive.use('vivariums').put(photo.imagePath, contents)

    const thumbnail = await client.get(`${url}/${photo.id}/thumbnail`).loginAs(user)
    thumbnail.assertStatus(200)
    assert.isTrue(contents.equals(thumbnail.body()))

    await drive.use('vivariums').delete(photo.imagePath)
    for (const kind of ['image', 'thumbnail']) {
      const response = await client.get(`${url}/${photo.id}/${kind}`).loginAs(user)
      response.assertStatus(404)
    }
    for (const path of ['/', url, `${url}?photo=${photo.id}`, `/vivariums/${vivarium.id}`]) {
      const response = await client.get(path).loginAs(user)
      response.assertStatus(200)
    }
  })
})

/**
 * Changes of the same photos at the same time, on several connections. The
 * database is emptied by truncation rather than rolled back, as a global
 * transaction would merge the connections into one (docs/architecture.md).
 */
test.group('Photos: changes on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  group.teardown(() => testUtils.db().seed())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })

  /**
   * Sends requests while the vivarium is locked, changes a photo behind
   * them, then lets them go on.
   */
  async function sendWhileChanging(
    vivarium: Vivarium,
    sends: (() => PromiseLike<ApiResponse>)[],
    change?: { photoId: string; set: string }
  ) {
    const blocker = await db.transaction()
    try {
      await blocker.rawQuery('select id from vivariums where id = ? for update', [vivarium.id])
      const sent = sends.map((send) => Promise.resolve(send()))
      await waitForLockWaiters(sends.length)
      if (change) {
        await blocker.rawQuery(`update photos set ${change.set} where id = ?`, [change.photoId])
      }
      await blocker.commit()
      return await Promise.all(sent)
    } finally {
      if (!blocker.isCompleted) {
        await blocker.rollback()
      }
    }
  }

  test('GAL-24 a photo hidden while it is chosen as the cover is refused', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const photo = await storePhoto(vivarium)

    const [response] = await sendWhileChanging(
      vivarium,
      [() => changePhoto(client, user, vivarium, ...writesOn(photo.id).choose)],
      { photoId: photo.id, set: 'in_gallery = false' }
    )

    response.assertFlashMessage('notification', HIDDEN)
    assert.isEmpty(await coversOf(vivarium))
  })

  test('GAL-25 two covers chosen at the same time leave one', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    await storeCover(vivarium)
    const photos = [await storePhoto(vivarium), await storePhoto(vivarium)]

    const responses = await sendWhileChanging(
      vivarium,
      photos.map(
        ({ id }) =>
          () =>
            changePhoto(client, user, vivarium, ...writesOn(id).choose)
      )
    )

    for (const response of responses) {
      response.assertStatus(303)
    }
    const covers = await coversOf(vivarium)
    assert.lengthOf(covers, 1)
    assert.include(
      photos.map(({ id }) => id),
      covers[0]
    )
  })

  test('GAL-30 a photo that becomes the cover while a member {$self}s it stays in place')
    .with(['hide', 'delete'] as const)
    .run(async ({ client, assert }, action) => {
      const user = await UserFactory.create()
      const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
      const member = await memberOf(vivarium)
      const photo = await writeFiles(await storePhoto(vivarium))

      const [response] = await sendWhileChanging(
        vivarium,
        [() => changePhoto(client, member, vivarium, ...writesOn(photo.id)[action])],
        { photoId: photo.id, set: 'is_cover = true' }
      )

      response.assertFlashMessage('notification', OWNER_ONLY)
      await photo.refresh()
      assert.deepInclude(photo.serialize(), { inGallery: true, isCover: true })
      assert.lengthOf(await filesOf(vivarium), 2)
    })

  test('GAL-31 "{$self}" sent while the vivarium is archived is refused once the archiving is done')
    .with(['update', 'hide', 'restore', 'delete', 'choose', 'remove'] as const)
    .run(async ({ client, assert }, action) => {
      const user = await UserFactory.create()
      const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
      const cover = await writeFiles(await storeCover(vivarium))
      const photo = await storePhoto(vivarium, { inGallery: action !== 'restore' })
      const before = await rowsOf(vivarium)
      const target = action === 'restore' || action === 'choose' ? photo : cover

      const response = await sendDuringArchiving(vivarium, () =>
        changePhoto(client, user, vivarium, ...writesOn(target.id)[action])
      )

      response.assertFlashMessage('notification', ARCHIVED)
      assert.deepEqual(await rowsOf(vivarium), before)
      assert.lengthOf(await filesOf(vivarium), 2)
    })
})
