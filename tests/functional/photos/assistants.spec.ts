import sharp from 'sharp'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import drive from '@adonisjs/drive/services/main'
import logger from '@adonisjs/core/services/logger'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { countQueries } from '#tests/helpers/schedule'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { storeEntry, vivariumWithLog } from '#tests/helpers/log'
import { photosOf, storeCover, storePhoto, webp, writeFiles } from '#tests/helpers/photos'
import {
  CLIENT_ID,
  authorizeQuery,
  callTool,
  clientDocument,
  connectApp,
  listTools,
  mcpRequest,
  pkce,
  restoreClients,
  serveClients,
} from '#tests/helpers/assistants'

/**
 * Photos for the assistants (docs/features/23-log-photos.md).
 */

const UNKNOWN_ID = '01900000-0000-7000-8000-000000000000'
const TITLE = 'Algae on the left glass'

function day(iso: string) {
  return DateTime.fromISO(iso, { zone: 'utc' })
}

function attach(vivarium: Vivarium, entry: LogEntry, attributes = {}) {
  return storePhoto(vivarium, { logEntryId: entry.id, inGallery: false, ...attributes })
}

/**
 * The image of a result of get_photo, after its text.
 */
function imageOf(result: { content: unknown[] } | undefined) {
  const [, image] = result!.content as { type: string; data: string; mimeType: string }[]
  return { type: image.type, mimeType: image.mimeType, bytes: Buffer.from(image.data, 'base64') }
}

test.group('Assistants: photos', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => serveClients({ [CLIENT_ID]: clientDocument() }))
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })
  group.each.teardown(() => restoreClients())

  test('LPH-22 list_photos returns the photos of the gallery and the hidden ones with their entry, from the most recent', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog(
      {},
      await UserFactory.merge({ firstName: 'Ada', lastName: 'Lovelace' }).create()
    )
    const { token } = await connectApp(user)
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const cover = await storeCover(vivarium, { takenOn: day('2026-01-05') })
    const attached = await attach(vivarium, entry, {
      authorId: user.id,
      caption: TITLE,
      takenOn: day('2026-01-10'),
    })
    await storePhoto(await VivariumFactory.merge({ userId: user.id }).create())

    const { data } = await callTool(client, token, 'list_photos', { vivariumId: vivarium.id })

    assert.deepEqual(data, {
      page: 1,
      lastPage: 1,
      photos: [
        {
          id: attached.id,
          caption: TITLE,
          inGallery: false,
          isCover: false,
          takenOn: '2026-01-10',
          authorName: 'Ada Lovelace',
          logEntry: { id: entry.id, category: { code: 'pruning', label: 'Pruning' } },
        },
        {
          id: cover.id,
          caption: null,
          inGallery: true,
          isCover: true,
          takenOn: '2026-01-05',
          authorName: null,
          logEntry: null,
        },
      ],
    })
  })

  test('LPH-22 list_photos is limited by the gallery, by dates and by pages of 50, and refuses a malformed date in the language of the user', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const [oldest, middle, latest] = [
      await storePhoto(vivarium, { takenOn: day('2026-01-01') }),
      await storePhoto(vivarium, { takenOn: day('2026-01-05'), inGallery: false }),
      await storePhoto(vivarium, { takenOn: day('2026-01-10') }),
    ]
    const list = (args: Record<string, unknown>) =>
      callTool(client, token, 'list_photos', { vivariumId: vivarium.id, ...args })

    for (const [args, expected] of [
      [{ inGallery: true }, [latest, oldest]],
      [{ inGallery: false }, [middle]],
      [{ from: '2026-01-05' }, [latest, middle]],
      [{ to: '2026-01-05' }, [middle, oldest]],
      [{ from: '2026-01-05', to: '2026-01-05' }, [middle]],
    ] as const) {
      const { data } = await list(args)
      assert.deepEqual(
        data.photos.map(({ id }: { id: string }) => id),
        expected.map(({ id }) => id),
        JSON.stringify(args)
      )
    }

    for (const [locale, message] of [
      ['en', 'Send a valid date as YYYY-MM-DD.'],
      ['fr', 'Indiquez une date valide au format AAAA-MM-JJ.'],
    ] as const) {
      await user.merge({ locale }).save()
      const malformed = await list({ from: '10/01/2026' })
      assert.isTrue(malformed.isError)
      assert.equal(malformed.text, message)
    }

    for (let index = 0; index < 48; index++) {
      await storePhoto(vivarium, { takenOn: day('2026-01-20') })
    }
    const first = await list({})
    assert.lengthOf(first.data.photos, 50)
    assert.equal(first.data.lastPage, 2)
    const second = await list({ page: 2 })
    assert.equal(second.data.page, 2)
    assert.deepEqual(
      second.data.photos.map(({ id }: { id: string }) => id),
      [oldest.id]
    )
  })

  test('LPH-23 get_photo returns a JPEG of 1024 px at most with its information, also hidden and on an archived vivarium, never enlarged', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const large = await attach(vivarium, entry, { caption: TITLE, takenOn: day('2026-01-10') })
    await drive.use('vivariums').put(large.imagePath, await webp(2000, 1000))
    const small = await writeFiles(await storePhoto(vivarium))
    await vivarium.merge({ archivedAt: DateTime.now() }).save()

    for (const [photo, width, height] of [
      [large, 1024, 512],
      [small, 300, 200],
    ] as const) {
      const { result, data } = await callTool(client, token, 'get_photo', {
        vivariumId: vivarium.id,
        photoId: photo.id,
      })
      const { type, mimeType, bytes } = imageOf(result)
      assert.deepEqual([type, mimeType], ['image', 'image/jpeg'])
      const metadata = await sharp(bytes).metadata()
      assert.deepEqual([metadata.format, metadata.width, metadata.height], ['jpeg', width, height])
      assert.equal(data.id, photo.id)
      if (photo === large) {
        assert.deepEqual(data, {
          id: large.id,
          caption: TITLE,
          inGallery: false,
          isCover: false,
          takenOn: '2026-01-10',
          authorName: null,
          logEntry: { id: entry.id, category: { code: 'pruning', label: 'Pruning' } },
        })
      }
    }
  })

  test('LPH-23 get_photo refuses a photo of another vivarium, unknown or without its file', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const other = await VivariumFactory.merge({ userId: user.id }).create()
    const elsewhere = await writeFiles(await storePhoto(other))
    const missing = await storePhoto(vivarium)

    for (const [photoId, message] of [
      [elsewhere.id, 'Photo not found.'],
      [UNKNOWN_ID, 'Photo not found.'],
      ['photo', 'Photo not found.'],
      [missing.id, 'This photo cannot be read.'],
    ]) {
      const refused = await callTool(client, token, 'get_photo', {
        vivariumId: vivarium.id,
        photoId,
      })
      assert.isTrue(refused.isError)
      assert.equal(refused.text, message)
      assert.lengthOf(refused.result!.content, 1)
    }
  })

  test('LPH-24 the tools of the log return the photos of each entry, without their images', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const first = await attach(vivarium, entry, { caption: TITLE })
    const second = await attach(vivarium, entry, { inGallery: true })
    const photos = [
      { id: first.id, caption: TITLE, inGallery: false },
      { id: second.id, caption: null, inGallery: true },
    ]

    const created = await callTool(client, token, 'create_log_entry', {
      vivariumId: vivarium.id,
      category: 'pruning',
      occurredAt: '2026-01-11T18:00',
    })
    assert.deepEqual(created.data.photos, [])

    const list = await callTool(client, token, 'list_log_entries', { vivariumId: vivarium.id })
    assert.deepEqual(
      list.data.entries.map((listed: { photos: unknown }) => listed.photos),
      [[], photos]
    )

    const updated = await callTool(client, token, 'update_log_entry', {
      vivariumId: vivarium.id,
      entryId: entry.id,
      comment: 'Cut short',
    })
    assert.deepEqual(updated.data.photos, photos)
  })

  test('LPH-24 list_log_entries makes as many queries for twenty entries with photos as for one', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const illustrate = async (hour: number) =>
      attach(
        vivarium,
        await storeEntry(
          vivarium,
          user,
          'pruning',
          day('2026-01-10').plus({ hours: hour }).toISO()!
        )
      )
    const list = () => callTool(client, token, 'list_log_entries', { vivariumId: vivarium.id })

    await illustrate(0)
    /**
     * The first call of an app may record its use.
     */
    await list()
    const one = await countQueries(list)
    for (let hour = 1; hour < 20; hour++) {
      await illustrate(hour)
    }

    assert.equal(await countQueries(list), one)
    const { data } = await list()
    assert.lengthOf(data.entries, 20)
    assert.isTrue(data.entries.every((entry: { photos: unknown[] }) => entry.photos.length === 1))
  })

  test('LPH-25 the read right is enough to see the photos of a vivarium the user sees, and no tool writes one', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user, ['read'])
    const photo = await writeFiles(await storePhoto(vivarium))
    const stranger = await UserFactory.create()
    const foreign = await VivariumFactory.merge({ userId: stranger.id }).create()
    const theirs = await writeFiles(await storePhoto(foreign))

    for (const [name, args] of [
      ['list_photos', {}],
      ['get_photo', { photoId: photo.id }],
    ] as const) {
      const seen = await callTool(client, token, name, { vivariumId: vivarium.id, ...args })
      assert.isFalse(seen.isError, name)
    }
    for (const [name, args] of [
      ['list_photos', {}],
      ['get_photo', { photoId: theirs.id }],
    ] as const) {
      const unseen = await callTool(client, token, name, { vivariumId: foreign.id, ...args })
      assert.isTrue(unseen.isError, name)
      assert.equal(unseen.text, 'Tank not found.', name)
    }

    const writer = await connectApp(await UserFactory.create())
    const response = await mcpRequest(client, writer.token, { method: 'tools/list', params: {} })
    const tools = response.body().result.tools as {
      name: string
      inputSchema: { properties: Record<string, unknown> }
      annotations: { readOnlyHint?: boolean }
    }[]
    const named = tools.filter(({ name }) => name.includes('photo'))
    assert.sameMembers(
      named.map(({ name }) => name),
      ['get_photo', 'list_photos']
    )
    assert.isTrue(named.every(({ annotations }) => annotations.readOnlyHint))
    const written = tools
      .filter(({ annotations }) => !annotations.readOnlyHint)
      .flatMap(({ inputSchema }) => Object.keys(inputSchema.properties))
    assert.isNotEmpty(written)
    assert.isEmpty(written.filter((field) => /photo|gallery|caption|image/i.test(field)))
    assert.includeMembers(await listTools(client, token), ['get_photo', 'list_photos'])
  })

  test('LPH-25 update_log_entry with a new date changes only the date of the photos of the entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog(
      {},
      await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    )
    const { token } = await connectApp(user)
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    await attach(vivarium, entry, { caption: TITLE, takenOn: day('2026-01-10') })
    await attach(vivarium, entry, { inGallery: true, takenOn: day('2026-01-10') })
    await storePhoto(vivarium, { takenOn: day('2026-01-10') })
    const state = async () => {
      const photos = await photosOf(vivarium)
      return photos.map((photo) => {
        const { updatedAt, ...row } = photo.serialize()
        return { ...row, takenOn: photo.takenOn.toISODate() }
      })
    }
    const before = await state()
    const update = (fields: Record<string, unknown>) =>
      callTool(client, token, 'update_log_entry', {
        vivariumId: vivarium.id,
        entryId: entry.id,
        ...fields,
      })

    const commented = await update({ comment: 'Cut short' })
    assert.isFalse(commented.isError)
    assert.deepEqual(await state(), before)

    const moved = await update({ occurredAt: '2026-01-08T00:30' })
    assert.isFalse(moved.isError)
    const [first, second, loose] = before
    assert.deepEqual(await state(), [
      { ...first, takenOn: '2026-01-08' },
      { ...second, takenOn: '2026-01-08' },
      loose,
    ])
  })

  test('LPH-25 the calls about photos are logged without caption nor image, refusals included', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const photo = await writeFiles(await storePhoto(vivarium, { caption: TITLE }))
    const missing = await storePhoto(vivarium, { caption: TITLE })
    const lines: unknown[][] = []
    const levels = ['info', 'warn', 'error'] as const
    for (const level of levels) {
      const log = logger[level].bind(logger) as (...args: unknown[]) => void
      logger[level] = ((...args: unknown[]) => {
        lines.push(args)
        log(...args)
      }) as never
    }
    let image: Buffer
    try {
      await callTool(client, token, 'list_photos', { vivariumId: vivarium.id })
      const shown = await callTool(client, token, 'get_photo', {
        vivariumId: vivarium.id,
        photoId: photo.id,
      })
      image = imageOf(shown.result).bytes
      const refused = await callTool(client, token, 'get_photo', {
        vivariumId: vivarium.id,
        photoId: missing.id,
      })
      assert.isTrue(refused.isError)
    } finally {
      /**
       * Back to the methods of the prototype.
       */
      for (const level of levels) {
        delete (logger as { [name in typeof level]?: unknown })[level]
      }
    }

    assert.deepEqual(
      lines
        .filter(([, message]) => message === 'MCP tool call')
        .map(([call]) => (call as { tool: string }).tool),
      ['list_photos', 'get_photo', 'get_photo']
    )
    const text = JSON.stringify(lines)
    assert.notInclude(text, TITLE)
    assert.notInclude(text, image.toString('base64').slice(0, 60))
    assert.notInclude(text, missing.imagePath)
  })

  test('LPH-26 the instructions of the MCP server, the consent screen and the connected apps of the profile cite the photos, in French and in English', async ({
    client,
    assert,
  }) => {
    const { user } = await vivariumWithLog()
    const { token } = await connectApp(user)
    const discover = await mcpRequest(client, token, { method: 'server/discover', params: {} })
    assert.match(discover.body().result.instructions, /photos.*list_photos.*get_photo/)

    for (const [locale, consentText, profileText] of [
      ['fr', 'ainsi que leurs photos, masquées comprises', 'consulter vos bacs et leurs photos'],
      ['en', 'as well as their photos, hidden ones included', 'view your tanks and their photos'],
    ] as const) {
      await user.merge({ locale }).save()
      const consent = await client
        .get('/oauth/authorize')
        .qs(authorizeQuery(pkce().challenge))
        .loginAs(user)
      consent.assertStatus(200)
      assert.include(textOf(renderedPage(consent)), consentText)
      const profile = await client.get('/profile').loginAs(user)
      assert.include(textOf(renderedPage(profile)), profileText)
    }
  })
})
