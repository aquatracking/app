import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type User from '#models/user'
import type Photo from '#models/photo'
import VivariumMember from '#models/vivarium_member'
import db from '@adonisjs/lucid/services/db'
import drive from '@adonisjs/drive/services/main'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import {
  changePhoto,
  FRAMING,
  photosOf,
  storeCover,
  storePhoto,
  writeFiles,
} from '#tests/helpers/photos'
import { storePlanned } from '#tests/helpers/routine'
import { countQueries } from '#tests/helpers/schedule'
import { fieldErrors } from '#tests/helpers/responses'
import { waitForLockWaiters } from '#tests/helpers/locks'
import { sendDuringArchiving } from '#tests/helpers/vivariums'

const FRAME = { x: 0.4, y: 0.6, height: 0.5 }

const NO_FRAMING = { framingX: null, framingY: null, framingHeight: null, framingPhotoRatio: null }

const PHOTO_CHANGED = {
  type: 'error',
  message: 'The photo has changed: adjust the framing again.',
}

const ARCHIVED = {
  type: 'error',
  message: 'This tank is archived: unarchive it to change it.',
}

/**
 * A vivarium of the user whose cover is a photo of 300 × 200 px on the
 * disk, framed or not.
 */
async function withCover(user: User, framed = false) {
  const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
  const cover = await writeFiles(await storeCover(vivarium, framed ? FRAMING : {}))
  return { vivarium, cover }
}

/**
 * The framing of a photo as in the database.
 */
async function framingOf(photo: Photo) {
  await photo.refresh()
  const { framingX, framingY, framingHeight, framingPhotoRatio } = photo
  return { framingX, framingY, framingHeight, framingPhotoRatio }
}

function sendFraming(
  client: ApiClient,
  user: User,
  photo: Photo,
  frame: Record<string, unknown>,
  from: Record<string, string> = { from: 'settings', tab: 'general' }
) {
  return client
    .put(`/vivariums/${photo.vivariumId}/photos/${photo.id}/framing`)
    .withInertia()
    .header('referer', `/vivariums/${photo.vivariumId}/edit`)
    .qs(from)
    .json(frame)
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

type ShapeProps = { id: string; tankShape: number; framing: unknown }

async function propsOf(client: ApiClient, user: User, url: string) {
  const response = await client.get(url).withInertia().loginAs(user)
  response.assertStatus(200)
  return response.inertiaProps as Record<string, any>
}

test.group('Tank shape', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('TNK-1 the pages receive the shape {shape} for {lengthCm} × {widthCm} × {heightCm}')
    .with([
      { lengthCm: 40, widthCm: 40, heightCm: 40, shape: 1 },
      { lengthCm: 40, widthCm: 90, heightCm: 40, shape: 1 },
      { lengthCm: 60, widthCm: null, heightCm: 30, shape: 2 },
      { lengthCm: 30, widthCm: 30, heightCm: 90, shape: 0.6 },
      { lengthCm: 200, widthCm: 50, heightCm: 40, shape: 3.3 },
      { lengthCm: null, widthCm: 30, heightCm: 40, shape: 2.25 },
      { lengthCm: 60, widthCm: 30, heightCm: null, shape: 2.25 },
      { lengthCm: null, widthCm: null, heightCm: null, shape: 2.25 },
    ])
    .run(async ({ client, assert }, { shape, ...dimensions }) => {
      const user = await UserFactory.create()
      const vivarium = await VivariumFactory.merge({ userId: user.id, ...dimensions }).create()
      const archived = await VivariumFactory.merge({
        userId: user.id,
        archivedAt: DateTime.now(),
        ...dimensions,
      }).create()

      const home = await propsOf(client, user, '/')
      const dashboard = await propsOf(client, user, `/vivariums/${vivarium.id}`)
      const settings = await propsOf(client, user, `/vivariums/${vivarium.id}/edit`)
      const archives = await propsOf(client, user, '/vivariums/archived')

      assert.equal(home.vivariums[0].tankShape, shape)
      assert.equal(dashboard.vivarium.tankShape, shape)
      assert.equal(settings.vivarium.tankShape, shape)
      assert.equal(archives.vivariums[0].id, archived.id)
      assert.equal(archives.vivariums[0].tankShape, shape)
    })

  test('TNK-3 changing the length or the height changes the shape the pages receive', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({
      userId: user.id,
      lengthCm: 60,
      heightCm: 30,
    }).create()
    const shapeAfter = async (lengthCm: string, heightCm: string) => {
      const response = await client
        .put(`/vivariums/${vivarium.id}`)
        .withInertia()
        .header('referer', `/vivariums/${vivarium.id}/edit`)
        .form({
          name: vivarium.name,
          description: '',
          waterType: 'fresh',
          startedOn: '2026-01-15',
          lengthCm,
          widthCm: '',
          heightCm,
          volumeLiters: '',
        })
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)
      response.assertStatus(303)
      const { vivarium: shown } = await propsOf(client, user, `/vivariums/${vivarium.id}`)
      return shown.tankShape
    }

    assert.equal(await shapeAfter('90', '30'), 3)
    assert.equal(await shapeAfter('90', '60'), 1.5)
    assert.equal(await shapeAfter('', '60'), 2.25)
  })
})

test.group('Photo framing', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })

  test('TNK-10 the selector, the "To do" list and the agenda receive the shape and the framing of each vivarium, without a query per vivarium', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const today = DateTime.now().setZone(user.timezone).toISODate()!
    const add = async (dimensions: { lengthCm: number; heightCm: number }, framed: boolean) => {
      const { vivarium } = await withCover(user, framed)
      await vivarium.merge(dimensions).save()
      await storePlanned(vivarium, { category: 'pruning' }, today)
      return vivarium
    }
    const queries = async () => [
      await countQueries(() => client.get('/').withInertia().loginAs(user)),
      await countQueries(() => client.get('/agenda').withInertia().loginAs(user)),
    ]
    const framed = await add({ lengthCm: 40, heightCm: 40 }, true)
    /**
     * The first request also records the last activity of the user.
     */
    await queries()
    const withOne = await queries()
    const unframed = await add({ lengthCm: 60, heightCm: 30 }, false)
    await add({ lengthCm: 30, heightCm: 40 }, true)
    await add({ lengthCm: 90, heightCm: 45 }, true)

    const withFour = await queries()
    const home = await propsOf(client, user, '/')
    const agenda = await propsOf(client, user, '/agenda')

    assert.deepEqual(withFour, withOne)
    const lists: Record<string, ShapeProps[]> = {
      selector: home.navigationVivariums,
      todo: home.todo,
      agenda: agenda.agendaDue.map((item: { vivarium: ShapeProps }) => item.vivarium),
    }
    for (const [name, list] of Object.entries(lists)) {
      assert.lengthOf(list, 4, name)
      assert.deepInclude(
        list.find(({ id }) => id === framed.id),
        { tankShape: 1, framing: { ...FRAME, photoRatio: 1.5 } },
        name
      )
      assert.deepInclude(
        list.find(({ id }) => id === unframed.id),
        { tankShape: 2, framing: null },
        name
      )
    }
  })

  test('TNK-11 the owner saves a framing, with the ratio read from the file, which does not change', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { vivarium, cover } = await withCover(user)
    const before = await drive.use('vivariums').getBytes(cover.imagePath)

    const response = await sendFraming(client, user, cover, FRAME)

    response.assertHeader('location', `/vivariums/${vivarium.id}/edit`)
    response.assertFlashMessage('notification', { type: 'success', message: 'Framing saved.' })
    assert.deepEqual(await framingOf(cover), FRAMING)
    const after = await drive.use('vivariums').getBytes(cover.imagePath)
    assert.isTrue(Buffer.from(after).equals(Buffer.from(before)))
    const { vivarium: shown } = await propsOf(client, user, `/vivariums/${vivarium.id}/edit`)
    assert.deepEqual(shown.framing, { ...FRAME, photoRatio: 1.5 })
  })

  test('TNK-11 the notification is in the language of the user', async ({ client }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium, cover } = await withCover(user)

    const saved = await sendFraming(client, user, cover, FRAME)
    const changed = await sendFraming(client, user, await storePhoto(vivarium), FRAME)
    await drive.use('vivariums').delete(cover.imagePath)
    const unreadable = await sendFraming(client, user, cover, FRAME)

    saved.assertFlashMessage('notification', { type: 'success', message: 'Cadrage enregistré.' })
    changed.assertFlashMessage('notification', {
      type: 'error',
      message: 'La photo a changé : recommencez le cadrage.',
    })
    unreadable.assertFlashMessage('notification', {
      type: 'error',
      message: 'Cette photo ne peut pas être lue.',
    })
  })

  test('TNK-12 a photo ratio sent in the request is ignored', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const { cover } = await withCover(user)

    await sendFraming(client, user, cover, {
      ...FRAME,
      ratio: 9,
      photoRatio: 9,
      framingPhotoRatio: 9,
    })

    assert.deepEqual(await framingOf(cover), FRAMING)
  })

  test('TNK-13 three null values clear the framing, even without the file of the photo', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const cleared = { x: null, y: null, height: null }
    const { cover } = await withCover(user, true)
    const { cover: withoutFile } = await withCover(user, true)
    await drive.use('vivariums').delete(withoutFile.imagePath)

    for (const framed of [cover, withoutFile]) {
      const response = await sendFraming(client, user, framed, cleared)

      response.assertHeader('location', `/vivariums/${framed.vivariumId}/edit`)
      response.assertFlashMessage('notification', { type: 'success', message: 'Framing saved.' })
      assert.deepEqual(await framingOf(framed), NO_FRAMING)
      assert.isTrue(framed.isCover)
    }
  })

  test('TNK-14 values out of bounds or incomplete are refused: {$i}')
    .with([
      { frame: { ...FRAME, x: -0.01 }, fields: ['x'] },
      { frame: { ...FRAME, x: 1.01 }, fields: ['x'] },
      { frame: { ...FRAME, y: -0.01 }, fields: ['y'] },
      { frame: { ...FRAME, y: 1.01 }, fields: ['y'] },
      { frame: { ...FRAME, height: 0 }, fields: ['height'] },
      { frame: { ...FRAME, height: -0.5 }, fields: ['height'] },
      { frame: { ...FRAME, height: 1.01 }, fields: ['height'] },
      { frame: { ...FRAME, x: null }, fields: ['x'] },
      { frame: { ...FRAME, y: null }, fields: ['y'] },
      { frame: { ...FRAME, height: null }, fields: ['height'] },
      { frame: { x: null, y: null, height: 0.5 }, fields: ['x', 'y'] },
      { frame: { x: 0.4, y: 0.6 }, fields: ['height'] },
      { frame: { x: null, y: null }, fields: ['height'] },
      { frame: {}, fields: ['x', 'y', 'height'] },
    ])
    .run(async ({ client, assert }, { frame, fields }) => {
      const user = await UserFactory.create()
      const { cover } = await withCover(user)
      const kept = { framingX: 0.1, framingY: 0.2, framingHeight: 0.3, framingPhotoRatio: 1.5 }
      await cover.merge(kept).save()

      const response = await sendFraming(client, user, cover, frame)

      for (const field of ['x', 'y', 'height']) {
        assert.lengthOf(fieldErrors(response, field) ?? [], fields.includes(field) ? 1 : 0, field)
      }
      assert.deepEqual(await framingOf(cover), kept)
    })

  test('TNK-14 the bounds themselves are accepted', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const { cover } = await withCover(user)

    await sendFraming(client, user, cover, { x: 0, y: 1, height: 1 })

    assert.deepEqual(await framingOf(cover), {
      framingX: 0,
      framingY: 1,
      framingHeight: 1,
      framingPhotoRatio: 1.5,
    })
  })

  test('TNK-16 a framing sent for a photo that is not the cover any more is refused, and that of the cover does not change', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { vivarium, cover } = await withCover(user, true)
    const replaced = await writeFiles(await storePhoto(vivarium, FRAMING))
    const deleted = await writeFiles(await storePhoto(vivarium))
    await changePhoto(client, user, vivarium, 'delete', `/photos/${deleted.id}`)
    const { vivarium: drawn, cover: removed } = await withCover(user, true)
    await changePhoto(client, user, drawn, 'delete', '/cover')

    for (const photo of [replaced, deleted, removed]) {
      for (const frame of [
        { x: 0.5, y: 0.5, height: 0.8 },
        { x: null, y: null, height: null },
      ]) {
        const response = await sendFraming(client, user, photo, frame)

        response.assertHeader('location', `/vivariums/${photo.vivariumId}/edit`)
        response.assertFlashMessage('notification', PHOTO_CHANGED)
      }
    }
    for (const photo of [cover, replaced, removed]) {
      assert.deepEqual(await framingOf(photo), FRAMING)
    }
  })

  test('TNK-17 a photo whose file is missing or is not a readable image cannot be framed', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { cover: missing } = await withCover(user, true)
    const { cover: corrupt } = await withCover(user, true)
    await drive.use('vivariums').delete(missing.imagePath)
    await drive.use('vivariums').put(corrupt.imagePath, 'not an image')

    for (const cover of [missing, corrupt]) {
      const response = await sendFraming(client, user, cover, { x: 0.5, y: 0.5, height: 0.8 })

      response.assertHeader('location', `/vivariums/${cover.vivariumId}/edit`)
      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'This photo cannot be read.',
      })
      assert.deepEqual(await framingOf(cover), FRAMING)
    }
  })

  test('TNK-18 the photo of another user cannot be framed, nor that of a shared vivarium by a member', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.create()
    const stranger = await UserFactory.create()
    const member = await UserFactory.create()
    const { vivarium, cover } = await withCover(owner, true)
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    const frame = { x: 0.5, y: 0.5, height: 0.8 }

    const byStranger = await sendFraming(client, stranger, cover, frame)
    const byMember = await sendFraming(client, member, cover, frame)

    byStranger.assertStatus(404)
    byMember.assertStatus(303)
    byMember.assertHeader('location', `/vivariums/${vivarium.id}/edit`)
    byMember.assertFlashMessage('notification', {
      type: 'error',
      message: 'Reserved to the owner of the tank.',
    })
    assert.deepEqual(await framingOf(cover), FRAMING)
  })

  test('TNK-19 a member receives the shape and the framing of the shared vivarium', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.create()
    const member = await UserFactory.create()
    const { vivarium } = await withCover(owner, true)
    await vivarium.merge({ lengthCm: 60, heightCm: 30 }).save()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })

    const home = await propsOf(client, member, '/')
    const dashboard = await propsOf(client, member, `/vivariums/${vivarium.id}`)

    for (const shown of [home.vivariums[0], home.navigationVivariums[0], dashboard.vivarium]) {
      assert.deepInclude(shown, {
        id: vivarium.id,
        tankShape: 2,
        framing: { ...FRAME, photoRatio: 1.5 },
      })
    }
  })

  test('TNK-20 the photo of an archived vivarium cannot be framed', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const { vivarium, cover } = await withCover(user, true)
    await vivarium.merge({ archivedAt: DateTime.now() }).save()

    for (const frame of [
      { x: 0.5, y: 0.5, height: 0.8 },
      { x: null, y: null, height: null },
    ]) {
      const response = await sendFraming(client, user, cover, frame)

      response.assertFlashMessage('notification', ARCHIVED)
    }
    assert.deepEqual(await framingOf(cover), FRAMING)
  })
})

/**
 * Framings that overlap another change of the vivarium, on several
 * connections: the database is emptied by truncation rather than rolled
 * back (docs/architecture.md).
 */
test.group('Photo framing on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  group.teardown(() => testUtils.db().seed())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })

  test('TNK-16 a framing sent while the cover is being {change} is refused')
    .with([
      { change: 'replaced' as const },
      { change: 'removed' as const },
      { change: 'deleted' as const },
    ])
    .run(async ({ client, assert }, { change }) => {
      const user = await UserFactory.create()
      const { vivarium, cover } = await withCover(user, true)
      const other = await storePhoto(vivarium)
      const changes = {
        replaced: ['put', '/cover', { photoId: other.id }],
        removed: ['delete', '/cover'],
        deleted: ['delete', `/photos/${cover.id}`],
      } as const
      const [method, path, body] = changes[change]

      /**
       * The change waits for the vivarium, which the blocker holds, then
       * the framing waits behind it.
       */
      const blocker = await db.transaction()
      let framing: ApiResponse
      try {
        await blocker.rawQuery('select id from vivariums where id = ? for update', [vivarium.id])
        const changing = Promise.resolve(changePhoto(client, user, vivarium, method, path, body))
        await waitForLockWaiters(1)
        const sent = Promise.resolve(
          sendFraming(client, user, cover, { x: 0.5, y: 0.5, height: 0.8 })
        )
        await waitForLockWaiters(2)
        await blocker.commit()
        await changing
        framing = await sent
      } finally {
        if (!blocker.isCompleted) {
          await blocker.rollback()
        }
      }

      framing.assertFlashMessage('notification', PHOTO_CHANGED)
      const photos = await photosOf(vivarium)
      assert.lengthOf(photos, change === 'deleted' ? 1 : 2)
      assert.deepEqual(
        photos.filter(({ isCover }) => isCover).map(({ id }) => id),
        change === 'replaced' ? [other.id] : []
      )
      assert.deepEqual(await framingOf(other), NO_FRAMING)
      if (change !== 'deleted') {
        assert.deepEqual(await framingOf(cover), FRAMING)
      }
    })

  test('TNK-20 a framing sent while the vivarium is archived is refused once the archiving is done', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { vivarium, cover } = await withCover(user, true)

    const response = await sendDuringArchiving(vivarium, () =>
      sendFraming(client, user, cover, { x: 0.5, y: 0.5, height: 0.8 })
    )

    response.assertHeader('location', `/vivariums/${vivarium.id}/edit`)
    response.assertFlashMessage('notification', ARCHIVED)
    assert.deepEqual(await framingOf(cover), FRAMING)
    assert.isTrue(vivarium.isArchived)
  })
})
