import sharp from 'sharp'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import type { ApiResponse } from '@japa/api-client'
import drive from '@adonisjs/drive/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { PhotoService } from '#services/photo_service'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import InvalidImageException from '#exceptions/invalid_image_exception'
import { memberOf } from '#tests/helpers/activity'
import { waitForLockWaiters } from '#tests/helpers/locks'
import { sendDuringArchiving } from '#tests/helpers/vivariums'
import { uploadedFiles, useUploadDirectory } from '#tests/helpers/uploads'
import { filesOf, jpeg, largeSvg, photosOf, sendPhoto, webp } from '#tests/helpers/photos'

const ARCHIVED = 'This tank is archived: unarchive it to change it.'
const FORMAT = 'Choose a JPEG, PNG or WebP image'

/**
 * A refusal in JSON, on the page: neither a redirection nor a page.
 */
function assertRefused(response: ApiResponse, status: number, message: string) {
  response.assertStatus(status)
  response.assertHeader('content-type', 'application/json; charset=utf-8')
  response.assertBodyContains({ message })
}

/**
 * An image of four plain quarters: red, green, blue and white, from the
 * top left to the bottom right.
 */
async function quarters(width: number, height: number) {
  const quarter = (background: string) =>
    sharp({
      create: { width: width / 2, height: height / 2, channels: 3, background },
    })
      .png()
      .toBuffer()
  return sharp({ create: { width, height, channels: 3, background: '#000000' } })
    .composite([
      { input: await quarter('#ff0000'), left: 0, top: 0 },
      { input: await quarter('#00ff00'), left: width / 2, top: 0 },
      { input: await quarter('#0000ff'), left: 0, top: height / 2 },
      { input: await quarter('#ffffff'), left: width / 2, top: height / 2 },
    ])
    .png()
    .toBuffer()
}

/**
 * Name of the main color of a file of the disk, and its dimensions.
 */
async function colorOf(path: string) {
  const image = sharp(await drive.use('vivariums').getBytes(path))
  const { width, height } = await image.metadata()
  const { channels } = await image.stats()
  const [red, green, blue] = channels.map(({ mean }) => mean > 200)
  const colors: Record<string, string> = {
    'true,false,false': 'red',
    'false,true,false': 'green',
    'false,false,true': 'blue',
    'true,true,true': 'white',
  }
  return { width, height, color: colors[String([red, green, blue])] ?? 'mixed' }
}

test.group('Photos: add', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })
  group.each.setup(() => useUploadDirectory())

  test('GAL-11 the owner and a member add a photo to the gallery, with its date, its caption and its author, never as the cover', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: owner.id }).create()
    const member = await memberOf(vivarium)

    for (const [index, user] of [owner, member].entries()) {
      const response = await sendPhoto(client, user, vivarium, await webp(), {
        takenOn: '2026-01-15',
        caption: '  New moss ',
      })

      response.assertStatus(201)
      const photos = await photosOf(vivarium)
      const photo = photos[index]
      response.assertBody({ id: photo.id })
      assert.equal(photo.takenOn.toISODate(), '2026-01-15')
      assert.deepInclude(photo.serialize(), {
        caption: 'New moss',
        authorId: user.id,
        inGallery: true,
        isCover: false,
      })
      assert.isNull(photo.framing)
    }
    assert.lengthOf(await filesOf(vivarium), 4)
  })

  test('GAL-12 a photo is stored in WebP, 2560 px at most, oriented and without EXIF, with a square thumbnail of 480 px', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()

    await sendPhoto(client, user, vivarium, await jpeg())

    const [photo] = await photosOf(vivarium)
    const disk = drive.use('vivariums')
    assert.deepEqual(await filesOf(vivarium), [
      `${vivarium.id}/${photo.id}-thumbnail.webp`,
      `${vivarium.id}/${photo.id}.webp`,
    ])
    const stored = await sharp(await disk.getBytes(photo.imagePath)).metadata()
    /**
     * The orientation is applied before resizing: the landscape photo
     * becomes a portrait, with no orientation left to apply.
     */
    assert.deepInclude(stored, { format: 'webp', width: 1707, height: 2560 })
    assert.isUndefined(stored.exif)
    assert.isUndefined(stored.orientation)
    const thumbnail = await sharp(await disk.getBytes(photo.thumbnailPath)).metadata()
    assert.deepInclude(thumbnail, { format: 'webp', width: 480, height: 480 })
    assert.isUndefined(thumbnail.exif)
  })

  test('GAL-12 a small photo is not enlarged, nor its thumbnail', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()

    await sendPhoto(client, user, vivarium, await webp(300, 200), { filename: 'small.webp' })

    const [photo] = await photosOf(vivarium)
    assert.deepInclude(await colorOf(photo.imagePath), { width: 300, height: 200 })
    assert.deepInclude(await colorOf(photo.thumbnailPath), { width: 200, height: 200 })
  })

  test(
    'GAL-13 a file too large, of another format or that cannot be decoded is refused in JSON, in the language of the user, and nothing is stored'
  )
    .with([
      {
        locale: 'en' as const,
        format: FORMAT,
        size: 'The file must not exceed 15mb',
        unreadable: 'This image cannot be read. Try a JPEG, PNG or WebP file.',
      },
      {
        locale: 'fr' as const,
        format: 'Choisissez une image JPEG, PNG ou WebP',
        size: 'Le fichier ne doit pas dépasser 15mb',
        unreadable: 'Cette image est illisible. Essayez un fichier JPEG, PNG ou WebP.',
      },
    ])
    .run(async ({ client, assert }, { locale, format, size, unreadable }) => {
      const user = await UserFactory.merge({ locale }).create()
      const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
      const photo = await jpeg()
      const heavy = (megabytes: number) =>
        Buffer.concat([photo, Buffer.alloc(megabytes * 1024 * 1024)])
      /**
       * An SVG has no binary signature: beyond the first 4100 bytes read to
       * find one, the type falls back on the file name.
       */
      const svg = largeSvg()
      assert.isAbove(svg.length, 4100)

      const cases: [Buffer, string, number, string][] = [
        [Buffer.from('not an image'), 'notes.txt', 422, format],
        [Buffer.from('text'), 'photo.jpg', 422, format],
        [svg, 'photo.png', 422, format],
        [heavy(15), 'photo.jpg', 422, size],
        [heavy(16), 'photo.jpg', 413, size],
        /**
         * A truncated JPEG has the signature of a JPEG.
         */
        [photo.subarray(0, 300), 'photo.jpg', 422, unreadable],
      ]
      for (const [contents, filename, status, message] of cases) {
        const response = await sendPhoto(client, user, vivarium, contents, { filename })
        assertRefused(response, status, message)
        /**
         * The window never sends again a file refused by its field.
         */
        if (status === 422) {
          assert.deepInclude(response.body().errors, { field: 'image', message }, filename)
        }
      }
      assert.isEmpty(await photosOf(vivarium))
      assert.isEmpty(await filesOf(vivarium))
    })

  test('GAL-13 the photo service does not decode another format than JPEG, PNG or WebP')
    .with(['svg', 'gif'] as const)
    .run(async ({ assert }, format) => {
      const user = await UserFactory.create()
      const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
      const path = join(app.tmpPath(), `${vivarium.id}.png`)
      await mkdir(app.tmpPath(), { recursive: true })
      /**
       * The SVG and GIF loaders of sharp are blocked (start/image_decoders.ts).
       */
      await writeFile(
        path,
        format === 'svg'
          ? largeSvg()
          : await sharp(await webp())
              .gif()
              .toBuffer()
      )

      try {
        await assert.rejects(
          () =>
            new PhotoService().add(vivarium, user, {
              sourcePath: path,
              crop: null,
              takenOn: DateTime.utc(),
              caption: null,
            }),
          InvalidImageException
        )
      } finally {
        await rm(path)
      }
      assert.isEmpty(await photosOf(vivarium))
    })

  test('GAL-14 a date missing, invalid or in the future for the user, or a caption too long, is refused', async ({
    client,
    assert,
  }) => {
    /**
     * Auckland is ahead of UTC, Honolulu behind: "today" is not the same.
     */
    const east = await UserFactory.merge({ timezone: 'Pacific/Auckland' }).create()
    const west = await UserFactory.merge({ timezone: 'Pacific/Honolulu' }).create()
    const image = await webp()
    for (const user of [east, west]) {
      const vivarium = await VivariumFactory.merge({
        userId: user.id,
        startedOn: DateTime.fromISO('2026-01-15'),
      }).create()
      const today = DateTime.now().setZone(user.timezone)
      const send = (fields: Record<string, string>) =>
        sendPhoto(client, user, vivarium, image, { filename: 'photo.webp', ...fields })

      for (const takenOn of ['', 'yesterday', '2026-02-30', today.plus({ days: 1 }).toISODate()!]) {
        const response = await send({ takenOn })
        response.assertStatus(422)
        assert.deepEqual(
          (response.body().errors as { field: string }[]).map(({ field }) => field),
          ['takenOn'],
          takenOn
        )
      }
      const tooLong = await send({ caption: 'x'.repeat(501) })
      tooLong.assertStatus(422)
      tooLong.assertBodyContains({ errors: [{ field: 'caption' }] })
      assert.isEmpty(await photosOf(vivarium))

      for (const fields of [
        { takenOn: today.toISODate()!, caption: 'x'.repeat(500) },
        { takenOn: '2010-01-01', caption: '' },
        { takenOn: '2010-01-01', caption: '   ' },
      ]) {
        const response = await send(fields)
        response.assertStatus(201)
      }
      const photos = await photosOf(vivarium)
      assert.deepEqual(
        photos.map(({ caption }) => caption),
        ['x'.repeat(500), null, null]
      )
    }
  })

  test('GAL-15 a crop keeps the part asked for of the oriented photo, turned by its EXIF or not', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const image = await quarters(400, 200)
    const source = () => sharp(image).jpeg()
    /**
     * Once turned by 90° clockwise (6), the photo is 200 × 400, with blue,
     * red, white and green from its top left to its bottom right.
     */
    const cases: [Buffer, Record<string, number>, object][] = [
      [
        await source().toBuffer(),
        { cropX: 0.55, cropY: 0.1, cropWidth: 0.4, cropHeight: 0.3 },
        { width: 160, height: 60, color: 'green' },
      ],
      [
        await source().withMetadata({ orientation: 6 }).toBuffer(),
        { cropX: 0.55, cropY: 0.05, cropWidth: 0.4, cropHeight: 0.4 },
        { width: 80, height: 160, color: 'red' },
      ],
      [
        await source().withMetadata({ orientation: 6 }).toBuffer(),
        { cropX: 0.05, cropY: 0.05, cropWidth: 0.4, cropHeight: 0.4 },
        { width: 80, height: 160, color: 'blue' },
      ],
    ]

    for (const [contents, crop, expected] of cases) {
      const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
      const response = await sendPhoto(client, user, vivarium, contents, crop)
      response.assertStatus(201)
      const [photo] = await photosOf(vivarium)
      assert.deepEqual(await colorOf(photo.imagePath), expected)
      const thumbnail = await colorOf(photo.thumbnailPath)
      assert.equal(thumbnail.color, (expected as { color: string }).color)
    }
  })

  test('GAL-15 a crop that ends on the edge stays within the photo once rounded', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()

    for (const crop of [
      { cropX: 0.335, cropY: 0.505, cropWidth: 0.665, cropHeight: 0.495 },
      { cropX: 0.9, cropY: 0.9, cropWidth: 0.1, cropHeight: 0.1 },
      { cropX: 0, cropY: 0, cropWidth: 1, cropHeight: 1 },
      { cropX: 0.7, cropY: 0.1, cropWidth: 0.30000000000000004, cropHeight: 0.9 },
    ]) {
      const response = await sendPhoto(client, user, vivarium, await webp(101, 101), crop)
      assert.equal(response.status(), 201, JSON.stringify(crop))
    }
  })

  test(
    'GAL-16 a crop incomplete, of less than a tenth or that goes out of the photo is refused: {$i}'
  )
    .with([
      { crop: { cropX: 0.1 }, fields: ['cropY', 'cropWidth', 'cropHeight'] },
      { crop: { cropX: 0, cropY: 0, cropWidth: 1 }, fields: ['cropHeight'] },
      { crop: { cropY: 0, cropWidth: 1, cropHeight: 1 }, fields: ['cropX'] },
      { crop: { cropX: 0, cropY: 0, cropWidth: 0.09, cropHeight: 1 }, fields: ['cropWidth'] },
      { crop: { cropX: 0, cropY: 0, cropWidth: 1, cropHeight: 0.09 }, fields: ['cropHeight'] },
      { crop: { cropX: 0.6, cropY: 0, cropWidth: 0.5, cropHeight: 1 }, fields: ['cropWidth'] },
      { crop: { cropX: 0, cropY: 0.6, cropWidth: 1, cropHeight: 0.5 }, fields: ['cropHeight'] },
      { crop: { cropX: -0.1, cropY: 0, cropWidth: 0.5, cropHeight: 1 }, fields: ['cropX'] },
      { crop: { cropX: 0, cropY: 0, cropWidth: 1.1, cropHeight: 1 }, fields: ['cropWidth'] },
    ])
    .run(async ({ client, assert }, { crop, fields }) => {
      const user = await UserFactory.create()
      const vivarium = await VivariumFactory.merge({ userId: user.id }).create()

      const response = await sendPhoto(
        client,
        user,
        vivarium,
        await webp(),
        crop as Record<string, number>
      )

      response.assertStatus(422)
      const errors = response.body().errors as { field: string }[]
      assert.deepEqual([...new Set(errors.map(({ field }) => field))].sort(), [...fields].sort())
      assert.isEmpty(await photosOf(vivarium))
      assert.isEmpty(await filesOf(vivarium))
    })

  test('GAL-17 an accepted photo leaves no temporary file, nor does a refused one', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.create()
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const archived = await VivariumFactory.merge({
      userId: user.id,
      archivedAt: DateTime.now(),
    }).create()
    const foreign = await VivariumFactory.merge({ userId: owner.id }).create()
    const photo = await webp()

    const accepted = await sendPhoto(client, user, vivarium, photo)
    accepted.assertStatus(201)
    const notAnImage = await sendPhoto(client, user, vivarium, Buffer.from('text'))
    const ofAnotherUser = await sendPhoto(client, user, foreign, photo)
    const ofArchived = await sendPhoto(client, user, archived, photo)

    assertRefused(notAnImage, 422, FORMAT)
    assertRefused(
      ofAnotherUser,
      404,
      'This tank does not exist, or you no longer have access to it.'
    )
    assertRefused(ofArchived, 403, ARCHIVED)
    assert.lengthOf(await photosOf(vivarium), 1)
    for (const refused of [archived, foreign]) {
      assert.isEmpty(await photosOf(refused))
      assert.isEmpty(await filesOf(refused))
    }
    assert.isEmpty(await uploadedFiles())
  })

  test('GAL-36 GAL-28 a missing session, a wrong CSRF token, a missing vivarium and an error of the server are answered in JSON', async ({
    client,
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const photo = await webp()
    const post = () =>
      client
        .post(`/vivariums/${vivarium.id}/photos`)
        .field('takenOn', '2026-01-15')
        .file('image', photo, { filename: 'photo.webp' })
        .redirects(0)
    const signedOut = 'Votre session a expiré : reconnectez-vous.'

    const cases: [ApiResponse, number, string][] = [
      [await post().header('accept-language', 'fr'), 401, signedOut],
      [await post().header('accept-language', 'fr').withCsrfToken(), 401, signedOut],
      [await post().loginAs(user), 403, 'La page a expiré : rechargez-la et réessayez.'],
      [
        await sendPhoto(client, user, { id: randomUUID() }, photo),
        404,
        "Ce bac n'existe pas, ou vous n'y avez plus accès.",
      ],
    ]
    const { add } = PhotoService.prototype
    cleanup(() => {
      PhotoService.prototype.add = add
    })
    PhotoService.prototype.add = () => Promise.reject(new Error('Disk full'))
    cases.push([
      await sendPhoto(client, user, vivarium, photo),
      500,
      'Une erreur est survenue. Réessayez.',
    ])

    for (const [response, status, message] of cases) {
      assertRefused(response, status, message)
    }
    assert.isEmpty(await photosOf(vivarium))
    assert.isEmpty(await uploadedFiles())
  })

  test('GAL-17 a body over the limit leaves no temporary file, even of a file already received', async ({
    client,
    assert,
  }) => {
    /**
     * Without session nor CSRF token: the bodyparser writes the first file,
     * then refuses the second one, before any other middleware.
     */
    const response = await client
      .post(`/vivariums/${randomUUID()}/photos`)
      .header('accept-language', 'fr')
      .file('first', Buffer.from('small'), { filename: 'first.jpg' })
      .file('second', Buffer.alloc(17 * 1024 * 1024), { filename: 'second.jpg' })
      .redirects(0)

    assertRefused(response, 413, 'Le fichier ne doit pas dépasser 15mb')
    assert.isEmpty(await uploadedFiles())
  })

  test('GAL-35 a multipart body sent to another route is neither read nor written to disk: {$self}')
    .with(['POST /vivariums', 'PUT /vivariums/:id/photos/:photoId'])
    .run(async ({ client, assert }, target) => {
      const user = await UserFactory.create()
      const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
      await sendPhoto(client, user, vivarium, await webp())
      const [photo] = await photosOf(vivarium)
      /**
       * Files go to a directory that does not exist: writing one would fail
       * the request with an error.
       */
      process.env.TMPDIR = join(tmpdir(), 'missing')

      /**
       * A complete form with its CSRF token in a header, which would create
       * the vivarium, or change the photo, if its body were read.
       */
      const request =
        target === 'POST /vivariums'
          ? client.post('/vivariums')
          : client.put(`/vivariums/${vivarium.id}/photos/${photo.id}`)
      const response = await request
        .withInertia()
        .header('referer', '/vivariums/create')
        .fields({
          kind: 'aquarium',
          name: 'Reef',
          description: 'Corals',
          waterType: 'salt',
          lengthCm: '100',
          widthCm: '50',
          heightCm: '60',
          volumeLiters: '280',
          startedOn: '2025-03-14',
          takenOn: '2025-03-14',
          caption: 'Changed',
        })
        .file('image', await webp(), { filename: 'photo.webp' })
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)

      response.assertStatus(target === 'POST /vivariums' ? 302 : 303)
      response.assertHeader('location', '/vivariums/create')
      assert.lengthOf(await Vivarium.query().where('user_id', user.id), 1)
      await photo.refresh()
      assert.isNull(photo.caption)
    })
})

/**
 * Photos added while the vivarium changes, on several connections. The
 * database is emptied by truncation rather than rolled back, as a global
 * transaction would merge the connections into one (docs/architecture.md).
 */
test.group('Photos: add on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  group.teardown(() => testUtils.db().seed())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })
  group.each.setup(() => useUploadDirectory())

  test('GAL-17 a photo whose vivarium is deleted meanwhile leaves no file', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const contents = await webp()

    const blocker = await db.transaction()
    let response: ApiResponse
    try {
      await blocker.rawQuery('select id from vivariums where id = ? for update', [vivarium.id])
      const sent = Promise.resolve(sendPhoto(client, user, vivarium, contents))
      await waitForLockWaiters(1)
      assert.lengthOf(await filesOf(vivarium), 2)
      await blocker.rawQuery('delete from vivariums where id = ?', [vivarium.id])
      await blocker.commit()
      response = await sent
    } finally {
      if (!blocker.isCompleted) {
        await blocker.rollback()
      }
    }

    assertRefused(response, 404, 'This tank does not exist, or you no longer have access to it.')
    assert.isEmpty(await filesOf(vivarium))
    assert.isEmpty(await uploadedFiles())
  })

  test('GAL-17 GAL-31 a photo sent while the vivarium is archived is refused in JSON once the archiving is done, and leaves no file', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const contents = await webp()

    const response = await sendDuringArchiving(vivarium, () =>
      sendPhoto(client, user, vivarium, contents)
    )

    assertRefused(response, 403, ARCHIVED)
    assert.isEmpty(await photosOf(vivarium))
    assert.isEmpty(await filesOf(vivarium))
    assert.isEmpty(await uploadedFiles())
  })
})
