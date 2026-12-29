import { v7 as uuidv7 } from 'uuid'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import Photo from '#models/photo'
import LogEntry from '#models/log_entry'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import drive from '@adonisjs/drive/services/main'
import i18nManager from '@adonisjs/i18n/services/main'
import type { ApiClient } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { LOG_CATEGORIES, type LogCategory } from '#catalog/log_categories'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { entryPlace, openedPhoto, photosOfDeletion } from '#helpers/entry_photos'
import { fieldErrors, renderedPage, textOf } from '#tests/helpers/responses'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { fakeEvents, restoreEvents } from '#tests/helpers/live_updates'
import { storePlanned, storeTask } from '#tests/helpers/routine'
import { countQueries } from '#tests/helpers/schedule'
import { activityProps, activityUrl, itemsOf, memberOf } from '#tests/helpers/activity'
import {
  deleteEntry,
  logEntries,
  postEntry,
  putEntry,
  storeEntry,
  vivariumWithLog,
} from '#tests/helpers/log'
import {
  inhabitantProps,
  populationUrl,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'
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

/**
 * Photos attached to the entries of the log
 * (docs/features/23-log-photos.md).
 */

const ARCHIVED = 'This tank is archived: unarchive it to change it.'
const OWNER_ONLY = { type: 'error', message: 'Reserved to the owner of the tank.' }
const FULL = '10 photos at most per entry.'
const NO_ENTRY = 'This entry no longer exists.'
const UNKNOWN_ID = '01900000-0000-7000-8000-000000000000'

/**
 * The fields an entry cannot do without, by category.
 */
const REQUIRED: Partial<Record<LogCategory, Parameters<typeof storeEntry>[4]>> = {
  water_change: { volumeLiters: 20 },
  product: { productName: 'Seachem Prime' },
  maintenance: { task: 'Filter' },
  note: { comment: 'Algae' },
}

interface PhotosProps {
  photos: { data: { id: string }[] }
  photo: { logEntry: { id: string; category: string; date: string } | null } | null
}

async function photosProps(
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
  return response.inertiaProps as unknown as PhotosProps
}

async function gridOf(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  tab: 'gallery' | 'hidden' = 'gallery'
) {
  const { photos } = await photosProps(client, user, vivarium, { tab })
  return photos.data.map(({ id }) => id)
}

function idsOf(items: { id: string }[]) {
  return items.map(({ id }) => id)
}

/**
 * A page as rendered by the server.
 */
async function htmlOf(client: ApiClient, user: User, url: string) {
  const response = await client.get(url).loginAs(user)
  response.assertStatus(200)
  return renderedPage(response)
}

/**
 * The thumbnails of an entry as rendered by the server: the photo, its
 * accessible name, and what is written over it.
 */
function thumbnailsOf(html: string, entry: LogEntry) {
  const row = html.split(`data-entry-photos="${entry.id}"`)[1]?.split('</li>')[0] ?? ''
  return [...row.matchAll(/<a([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attributes, content]) => ({
    id: attributes.match(/data-entry-photo="([^"]+)"/)![1],
    name: textOf(attributes.match(/aria-label="([^"]*)"/)![1]),
    text: textOf(content),
  }))
}

async function daysOf(vivarium: Vivarium) {
  const photos = await photosOf(vivarium)
  return photos.map(({ takenOn }) => takenOn.toISODate())
}

/**
 * Photos attached to an entry, hidden unless told otherwise, without
 * their files.
 */
async function attach(entry: LogEntry, count: number, attributes: Partial<Photo> = {}) {
  const photos: Photo[] = []
  for (let index = 0; index < count; index++) {
    photos.push(
      await storePhoto({ id: entry.vivariumId } as Vivarium, {
        logEntryId: entry.id,
        inGallery: false,
        ...attributes,
      })
    )
  }
  return photos
}

test.group('Photos of the log: add', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })
  group.each.teardown(() => unfreezeNow())

  test('LPH-1 the owner and a member attach a photo to an entry of each category, even of someone else, hidden or in the gallery', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const member = await memberOf(vivarium)
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const image = await webp()
    const expected: Record<'hidden' | 'gallery', string[]> = { hidden: [], gallery: [] }

    for (const category of LOG_CATEGORIES) {
      const entry =
        category === 'inhabitants'
          ? await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 5, { authorId: user.id })
          : await storeEntry(vivarium, user, category, '2026-01-10T18:00:00Z', REQUIRED[category])
      for (const [author, inGallery] of [
        [user, false],
        [member, true],
      ] as const) {
        const response = await sendPhoto(client, author, vivarium, image, {
          logEntryId: entry.id,
          ...(inGallery && { inGallery: 'true' }),
        })
        response.assertStatus(201)
        const photo = await Photo.query().orderBy('id', 'desc').firstOrFail()
        assert.deepInclude(
          photo.serialize(),
          { logEntryId: entry.id, authorId: author.id, inGallery, isCover: false },
          category
        )
        expected[inGallery ? 'gallery' : 'hidden'].push(photo.id)
      }
    }

    assert.sameMembers(await gridOf(client, user, vivarium, 'hidden'), expected.hidden)
    assert.sameMembers(await gridOf(client, user, vivarium), expected.gallery)
  })

  test('LPH-2 the 11th photo of an entry is refused, without any file', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    await attach(entry, 9)
    const image = await webp()

    const tenth = await sendPhoto(client, user, vivarium, image, { logEntryId: entry.id })
    tenth.assertStatus(201)
    const files = await filesOf(vivarium)
    assert.lengthOf(files, 2)

    const response = await sendPhoto(client, user, vivarium, image, { logEntryId: entry.id })

    response.assertStatus(422)
    response.assertBodyContains({ errors: [{ field: 'logEntryId', message: FULL }] })
    assert.lengthOf(await photosOf(vivarium), 10)
    assert.deepEqual(await filesOf(vivarium), files)
  })

  test('LPH-3 a photo for an entry of another vivarium, deleted or unknown is refused, and the database refuses such a link', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const other = await VivariumFactory.merge({ userId: user.id }).create()
    const elsewhere = await storeEntry(other, user, 'pruning', '2026-01-10T18:00:00Z')
    const deleted = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    await deleted.delete()

    for (const logEntryId of [elsewhere.id, deleted.id, UNKNOWN_ID]) {
      const response = await sendPhoto(client, user, vivarium, await webp(), { logEntryId })
      response.assertStatus(404)
      response.assertHeader('content-type', 'application/json; charset=utf-8')
      response.assertBodyContains({ message: NO_ENTRY })
    }

    assert.isEmpty(await Photo.all())
    assert.isEmpty(await filesOf(vivarium))
    assert.isEmpty(await filesOf(other))
    await assert.rejects(
      () => storePhoto(vivarium, { logEntryId: elsewhere.id }),
      /photos_log_entry_foreign/
    )
  })

  test('LPH-4 a date with an entry, and the gallery without one, are refused; without an entry a photo stays in the gallery', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const image = await webp()

    const dated = await sendPhoto(client, user, vivarium, image, {
      logEntryId: entry.id,
      takenOn: '2026-01-10',
    })
    dated.assertStatus(422)
    dated.assertBodyContains({ errors: [{ field: 'takenOn' }] })
    for (const inGallery of ['true', 'false']) {
      const loose = await sendPhoto(client, user, vivarium, image, { inGallery })
      loose.assertStatus(422)
      loose.assertBodyContains({ errors: [{ field: 'inGallery' }] })
    }
    assert.isEmpty(await photosOf(vivarium))
    assert.isEmpty(await filesOf(vivarium))

    const added = await sendPhoto(client, user, vivarium, image)
    added.assertStatus(201)
    const [photo] = await photosOf(vivarium)
    assert.deepInclude(photo.serialize(), { inGallery: true, logEntryId: null })
  })

  test('LPH-5 a saved entry gives its id to the page it goes back to, by "Add", "Done" or an edition', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'week', weekdays: [4], startsOn: '2026-01-01' }
    )
    const planned = await storePlanned(vivarium, { category: 'pruning' }, '2026-01-10')
    const form = { category: 'pruning', occurredAt: '2026-01-10T18:00' }
    const todo = `/vivariums/${vivarium.id}/todo`

    for (const [fields, qs, location] of [
      [{}, {}, `/vivariums/${vivarium.id}`],
      [{ recurringTaskId: task.id }, { from: 'todo' }, todo],
      [{ plannedEntryId: planned.id }, { from: 'todo' }, todo],
    ] as [Record<string, string>, Record<string, string>, string][]) {
      const response = await postEntry(client, user, vivarium, { ...form, ...fields }, qs)
      response.assertHeader('location', location)
      const last = await LogEntry.query().orderBy('id', 'desc').firstOrFail()
      response.assertFlashMessage('logEntryId', last.id)
    }

    const entry = await LogEntry.query().orderBy('id').firstOrFail()
    const edited = await putEntry(client, user, vivarium, entry.id, { ...form, comment: 'Edited' })
    edited.assertHeader('location', activityUrl(vivarium))
    edited.assertFlashMessage('logEntryId', entry.id)

    const page = await client
      .get(activityUrl(vivarium))
      .withFlashMessages({ logEntryId: entry.id })
      .withInertia()
      .loginAs(user)
    assert.equal(page.body().flash.logEntryId, entry.id)
  })

  test('LPH-5 a refused entry gives no id, for a field or on an archived vivarium, which is notified', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'note', '2026-01-10T18:00:00Z', {
      comment: 'Kept',
    })
    const form = { category: 'pruning', occurredAt: '2026-01-10T18:00' }
    const save = (fields: Record<string, string>) => [
      () => postEntry(client, user, vivarium, { ...form, ...fields }),
      () => putEntry(client, user, vivarium, entry.id, { ...form, ...fields }),
    ]

    for (const send of save({ occurredAt: 'yesterday' })) {
      const response = await send()
      assert.isNotEmpty(fieldErrors(response, 'occurredAt'))
      assert.notProperty(response.flashMessages(), 'logEntryId')
    }

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    for (const send of save({})) {
      const response = await send()
      response.assertFlashMessage('notification', { type: 'error', message: ARCHIVED })
      assert.notProperty(response.flashMessages(), 'logEntryId')
    }
    assert.lengthOf(await LogEntry.all(), 1)
  })

  test('LPH-6 a photo has the day of its entry where it is sent from, and the next ones the same, even tomorrow for a member', async ({
    client,
    assert,
  }) => {
    freezeNow('2026-01-15T23:45:00Z')
    const paris = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { vivarium } = await vivariumWithLog({}, paris)
    const member = await memberOf(vivarium, { timezone: 'Pacific/Honolulu' })
    const entry = await storeEntry(vivarium, paris, 'pruning', '2026-01-15T23:30:00Z')

    for (const author of [paris, member]) {
      const response = await sendPhoto(client, author, vivarium, await webp(), {
        logEntryId: entry.id,
      })
      response.assertStatus(201)
    }

    assert.deepEqual(await daysOf(vivarium), ['2026-01-16', '2026-01-16'])
  })

  test('LPH-19 a stranger gets a 404, and an archived vivarium refuses a photo in JSON but still shows those of its entries', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const member = await memberOf(vivarium)
    const stranger = await UserFactory.create()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const photos = await attach(entry, 2)
    const send = async (author: User) =>
      sendPhoto(client, author, vivarium, await webp(), { logEntryId: entry.id })

    const unseen = await send(stranger)
    unseen.assertStatus(404)

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    for (const author of [user, member]) {
      const refused = await send(author)
      refused.assertStatus(403)
      refused.assertBodyContains({ message: ARCHIVED })
      const [shown] = await logEntries(client, author, vivarium)
      assert.deepEqual(idsOf(shown.photos), idsOf(photos))
    }
    assert.lengthOf(await photosOf(vivarium), 2)
    assert.isEmpty(await filesOf(vivarium))
  })
})

test.group('Photos of the log: dates', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('LPH-7 a new instant of the entry moves its photos to its day and in the grid', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog(
      {},
      await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    )
    const entry = await storeEntry(vivarium, user, 'note', '2026-01-15T23:30:00Z', {
      comment: 'Algae',
    })
    const day = (iso: string) => DateTime.fromISO(iso, { zone: 'utc' })
    const attached = idsOf(
      await attach(entry, 2, { inGallery: true, takenOn: day('2026-01-16') })
    ).reverse()
    const [hidden] = await attach(entry, 1, { takenOn: day('2026-01-16') })
    const between = await storePhoto(vivarium, { takenOn: day('2026-01-12') })
    assert.deepEqual(await gridOf(client, user, vivarium), [...attached, between.id])

    const response = await putEntry(client, user, vivarium, entry.id, {
      category: 'note',
      occurredAt: '2026-01-10T00:30',
      comment: 'Algae',
    })

    response.assertFlashMessage('logEntryId', entry.id)
    assert.deepEqual(await gridOf(client, user, vivarium), [between.id, ...attached])
    await hidden.refresh()
    assert.equal(hidden.takenOn.toISODate(), '2026-01-10')
  })

  test('LPH-7 an entry edited without a new instant keeps the date of its photos, even from another time zone and with another category', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog(
      {},
      await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    )
    const member = await memberOf(vivarium)
    const entry = await storeEntry(vivarium, user, 'note', '2026-01-15T23:30:00Z', {
      comment: 'Algae',
    })
    await attach(entry, 2, { takenOn: DateTime.fromISO('2026-01-16', { zone: 'utc' }) })

    const response = await putEntry(client, member, vivarium, entry.id, {
      category: 'pruning',
      occurredAt: '2026-01-15T23:30',
      comment: 'Cut',
    })

    response.assertFlashMessage('logEntryId', entry.id)
    await entry.refresh()
    assert.equal(entry.category, 'pruning')
    assert.deepEqual(await daysOf(vivarium), ['2026-01-16', '2026-01-16'])
    const [shown] = await logEntries(client, member, vivarium)
    assert.lengthOf(shown.photos, 2)
  })

  test('LPH-8 the caption of an attached photo changes, not its date until its entry is deleted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const [photo] = await attach(entry, 1, {
      inGallery: true,
      takenOn: DateTime.fromISO('2026-01-10', { zone: 'utc' }),
    })
    const change = async (body: Record<string, string>) => {
      const response = await changePhoto(client, user, vivarium, 'put', `/photos/${photo.id}`, body)
      await photo.refresh()
      return { response, state: [photo.takenOn.toISODate(), photo.caption] }
    }

    const captioned = await change({ caption: 'Algae' })
    assert.deepEqual(captioned.state, ['2026-01-10', 'Algae'])

    const dated = await change({ caption: 'Changed', takenOn: '2026-01-02' })
    assert.deepEqual(fieldErrors(dated.response, 'takenOn'), [
      'The date follows that of the entry.',
    ])
    assert.deepEqual(dated.state, ['2026-01-10', 'Algae'])

    await deleteEntry(client, user, vivarium, entry.id)
    const undated = await change({ caption: 'Kept' })
    assert.deepEqual(undated.state, ['2026-01-10', 'Kept'])
    assert.isNull(photo.logEntryId)
    const moved = await change({ caption: 'Kept', takenOn: '2026-01-02' })
    assert.deepEqual(moved.state, ['2026-01-02', 'Kept'])

    const uncaptioned = await change({ takenOn: '2026-01-03' })
    assert.lengthOf(fieldErrors(uncaptioned.response, 'caption'), 1)
    assert.deepEqual(uncaptioned.state, ['2026-01-02', 'Kept'])
  })
})

test.group('Photos of the log: show', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('LPH-9 the activity and the page of an inhabitant give the photos of each entry in the order they were sent', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const arrival = await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 5)
    const note = await storeEntry(vivarium, user, 'note', '2026-01-10T19:00:00Z', {
      comment: 'Algae',
    })
    await storeEntry(vivarium, user, 'pruning', '2026-01-10T20:00:00Z')

    /**
     * Stored in another order than they were sent.
     */
    const sent = Array.from({ length: 10 }, (_, index) => uuidv7({ msecs: 1767000000000 + index }))
    for (const id of [...sent].reverse()) {
      await attach(arrival, 1, { id })
    }
    const four = idsOf(await attach(note, 4))

    for (const qs of [{}, { tab: 'log' }] as Record<string, string>[]) {
      const { days } = await activityProps(client, user, vivarium, qs)
      const photos = Object.fromEntries(
        itemsOf(days, 'entry').map((entry) => [entry.category, idsOf(entry.photos)])
      )
      assert.deepEqual(photos, { inhabitants: sent, note: four, pruning: [] })
    }
    const { entries } = await inhabitantProps(client, user, vivarium, neons)
    assert.deepEqual(idsOf(entries[0].photos), sent)
  })

  test('LPH-9 the server renders 4 thumbnails and "+6" for 10 photos, 4 alone for 4, none without photo', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const ten = await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 5)
    const four = await storeMovement(neons, '2026-01-11T18:00:00Z', 'census', 5)
    const none = await storeMovement(neons, '2026-01-12T18:00:00Z', 'census', 5)
    const [captioned] = await attach(ten, 1, { caption: 'First day' })
    const others = await attach(ten, 9)
    const alone = await attach(four, 4)

    for (const url of [
      activityUrl(vivarium),
      `${activityUrl(vivarium)}?tab=log`,
      populationUrl(vivarium, neons),
    ]) {
      const html = await htmlOf(client, user, url)
      assert.deepEqual(thumbnailsOf(html, ten), [
        { id: captioned.id, name: 'First day', text: '' },
        { id: others[0].id, name: 'Photo 2 of 10', text: '' },
        { id: others[1].id, name: 'Photo 3 of 10', text: '' },
        { id: others[2].id, name: 'Photo 4 of 10 and 6 other photos', text: '+6' },
      ])
      assert.deepEqual(
        thumbnailsOf(html, four),
        alone.map(({ id }, index) => ({ id, name: `Photo ${index + 1} of 4`, text: '' }))
      )
      assert.isEmpty(thumbnailsOf(html, none))
    }
  })

  test('LPH-10 the activity and the page of an inhabitant make as many queries for twenty entries with photos as for one', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const member = await memberOf(vivarium)
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const illustrate = async (day: number) => {
      const occurredAt = DateTime.utc(2026, 1, day, 18).toISO()!
      const entry = await storeMovement(neons, occurredAt, 'census', 5, { authorId: user.id })
      await attach(entry, 1, { authorId: user.id })
      await attach(entry, 1, { authorId: member.id })
    }
    const count = async () => [
      await countQueries(() => activityProps(client, user, vivarium)),
      await countQueries(() => logEntries(client, user, vivarium)),
      await countQueries(() => inhabitantProps(client, user, vivarium, neons)),
    ]

    await illustrate(1)
    /**
     * The first visit may make a query more.
     */
    await count()
    const one = await count()
    for (let day = 2; day <= 20; day++) {
      await illustrate(day)
    }

    assert.deepEqual(await count(), one)
    const entries = await logEntries(client, user, vivarium)
    assert.lengthOf(entries, 20)
    assert.isTrue(entries.every(({ photos }) => photos.length === 2))
  })

  test('LPH-11 a photo open in Photos gives the category and the day of its entry for the viewer, where the activity shows it, or no entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog(
      {},
      await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    )
    const member = await memberOf(vivarium)
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-15T23:30:00Z')
    /**
     * More recent days than a page holds: only the date leads to the entry.
     */
    for (let day = 1; day <= 25; day++) {
      await storeEntry(vivarium, user, 'pruning', DateTime.utc(2026, 2, day, 12).toISO()!)
    }
    const [attached] = await attach(entry, 1)
    const loose = await storePhoto(vivarium)

    for (const [viewer, date] of [
      [user, '2026-01-16'],
      [member, '2026-01-15'],
    ] as const) {
      const { photo } = await photosProps(client, viewer, vivarium, {
        tab: 'hidden',
        photo: attached.id,
      })
      assert.deepEqual(photo!.logEntry, { id: entry.id, category: 'pruning', date })
      assert.include(idsOf(await logEntries(client, viewer, vivarium, { date })), entry.id)

      const { qs, hash } = entryPlace(photo!.logEntry!)
      assert.deepEqual([qs, hash], [{ tab: 'log', date }, `#entry-${entry.id}`])
      const url = `${activityUrl(vivarium)}?${new URLSearchParams(qs)}`
      assert.include(await htmlOf(client, viewer, url), `id="${hash.slice(1)}"`)
    }
    assert.notInclude(idsOf(await logEntries(client, user, vivarium)), entry.id)

    const { photo } = await photosProps(client, user, vivarium, { photo: loose.id })
    assert.isNull(photo!.logEntry)
  })

  test('LPH-12 the author of an attached photo is given on a shared vivarium and for the photo of someone else', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog(
      {},
      await UserFactory.merge({ firstName: 'Marie', lastName: 'Curie' }).create()
    )
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    await attach(entry, 1, { authorId: user.id })
    const authors = async (viewer = user) => {
      const [shown] = await logEntries(client, viewer, vivarium)
      return shown.photos.map(({ author }) => author)
    }

    assert.deepEqual(await authors(), [null])

    const member = await memberOf(vivarium)
    await member.merge({ firstName: 'Pierre', lastName: 'Curie' }).save()
    await attach(entry, 1, { authorId: member.id })
    for (const viewer of [user, member]) {
      assert.deepEqual(await authors(viewer), [{ name: 'Marie Curie' }, { name: 'Pierre Curie' }])
    }

    await vivarium.related('members').query().delete()
    assert.deepEqual(await authors(), [null, { name: 'Pierre Curie' }])
    await member.delete()
    assert.deepEqual(await authors(), [null, { name: null }])
  })
})

test.group('Photos of the log: change and delete', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })
  group.each.teardown(() => restoreEvents())

  test('LPH-13 an attached photo put in the gallery, then hidden, stays attached', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const [photo] = await attach(entry, 1)

    for (const [inGallery, message] of [
      [true, 'Photo added to the gallery.'],
      [false, 'Photo hidden.'],
    ] as const) {
      const response = await changePhoto(
        client,
        user,
        vivarium,
        'put',
        `/photos/${photo.id}/gallery`,
        { inGallery }
      )
      response.assertFlashMessage('notification', { type: 'success', message })
      await photo.refresh()
      assert.deepInclude(photo.serialize(), { inGallery, logEntryId: entry.id })
      const [shown] = await logEntries(client, user, vivarium)
      assert.deepEqual(idsOf(shown.photos), [photo.id])
    }
  })

  test('LPH-13 a change of a photo goes back to the page it was open on, with the photo, a deletion without it', async ({
    client,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const entry = await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 5)

    for (const [context, location] of [
      [
        { from: 'activity', activity: 'tab=log&category=inhabitants&date=2026-01-10' },
        `${activityUrl(vivarium)}?tab=log&category=inhabitants&date=2026-01-10`,
      ],
      [
        { from: 'inhabitant', inhabitant: neons.id, page: '2' },
        `${populationUrl(vivarium, neons)}?page=2`,
      ],
    ] as [Record<string, string>, string][]) {
      const [photo] = await attach(entry, 1)
      const qs = `?${new URLSearchParams({ ...context, photo: photo.id })}`
      const path = `/photos/${photo.id}`

      for (const [target, body] of [
        [`${path}/gallery`, { inGallery: true }],
        [`${path}/gallery`, { inGallery: false }],
        [path, { caption: 'Algae' }],
      ] as [string, Record<string, unknown>][]) {
        const response = await changePhoto(client, user, vivarium, 'put', target + qs, body)
        response.assertHeader('location', `${location}&photo=${photo.id}`)
      }
      const deletion = await changePhoto(client, user, vivarium, 'delete', path + qs)
      deletion.assertHeader('location', location)
    }
  })

  test('LPH-13 "?photo=" opens a photo of an entry of the page, among those of its entry, and is ignored for another', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const entry = await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 5)
    const other = await storeMovement(neons, '2026-01-11T18:00:00Z', 'census', 5)
    const photos = await attach(entry, 6)
    await attach(other, 1)
    const loose = await storePhoto(vivarium)

    for (const path of [activityUrl(vivarium), populationUrl(vivarium, neons)]) {
      const open = async (id: string) => {
        const url = `${path}?photo=${id}`
        const response = await client.get(url).withInertia().loginAs(user)
        response.assertStatus(200)
        assert.notProperty(response.flashMessages(), 'notification')
        const page = response.body() as {
          url: string
          props: {
            days?: Parameters<typeof itemsOf>[0]
            entries?: { id: string; photos: { id: string }[] }[]
          }
        }
        const { days, entries } = page.props
        return openedPhoto(page.url, entries ?? itemsOf(days!, 'entry'))
      }

      // Hidden behind "+N", it opens all the same
      const opened = await open(photos[5].id)
      assert.equal(opened?.entryId, entry.id)
      assert.equal(opened?.photo.id, photos[5].id)
      assert.deepEqual(opened?.neighbours, { previousId: photos[4].id, nextId: null })
      const first = await open(photos[0].id)
      assert.deepEqual(first?.neighbours, { previousId: null, nextId: photos[1].id })

      for (const id of [loose.id, UNKNOWN_ID, 'unknown']) {
        assert.isNull(await open(id))
      }
    }
  })

  test('LPH-14 deleting an attached photo keeps the entry and its other photos', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const [first, second, third] = await attach(entry, 3)
    await writeFiles(second)

    await changePhoto(client, user, vivarium, 'delete', `/photos/${second.id}`)

    const [shown] = await logEntries(client, user, vivarium)
    assert.equal(shown.id, entry.id)
    assert.deepEqual(idsOf(shown.photos), idsOf([first, third]))
    assert.isEmpty(await filesOf(vivarium))
  })

  test('LPH-15 deleting an entry deletes its hidden photos with their files and keeps those of the gallery', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    for (const photo of await attach(entry, 2)) {
      await writeFiles(photo)
    }
    const [kept] = await attach(entry, 1, { inGallery: true })
    await writeFiles(kept)
    const loose = await storePhoto(vivarium, { inGallery: false })

    await deleteEntry(client, user, vivarium, entry.id)

    assert.isNull(await LogEntry.find(entry.id))
    const photos = await photosOf(vivarium)
    assert.deepEqual(idsOf(photos), idsOf([kept, loose]))
    assert.isNull(photos[0].logEntryId)
    assert.isTrue(photos[0].inGallery)
    assert.sameMembers(await filesOf(vivarium), [kept.imagePath, kept.thumbnailPath])
  })

  test('LPH-15 the confirmation of the deletion of an entry tells both numbers, in the singular and in the plural, in French and in English', ({
    assert,
  }) => {
    const texts = (locale: string) => {
      const i18n = i18nManager.locale(locale)
      return [
        [1, 0],
        [2, 0],
        [1, 1],
        [2, 3],
        [0, 1],
        [0, 2],
      ].map(([hidden, inGallery]) => {
        const text = photosOfDeletion([
          ...Array.from({ length: hidden }, () => ({ inGallery: false })),
          ...Array.from({ length: inGallery }, () => ({ inGallery: true })),
        ])!
        return i18n.t(text.key, text.data)
      })
    }

    assert.deepEqual(texts('fr'), [
      'Sa photo sera supprimée.',
      'Ses 2 photos seront supprimées.',
      '1 photo sera supprimée, 1 restera dans la galerie.',
      '2 photos seront supprimées, 3 resteront dans la galerie.',
      'Sa photo restera dans la galerie.',
      'Ses 2 photos resteront dans la galerie.',
    ])
    assert.deepEqual(texts('en'), [
      'Its photo will be deleted.',
      'Its 2 photos will be deleted.',
      '1 photo will be deleted, 1 will stay in the gallery.',
      '2 photos will be deleted, 3 will stay in the gallery.',
      'Its photo will stay in the gallery.',
      'Its 2 photos will stay in the gallery.',
    ])
    assert.isNull(photosOfDeletion([]))
  })

  test('LPH-16 a member deletes the entry of the cover, which stays with its framing and stays reserved to the owner', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const member = await memberOf(vivarium)
    const entry = await storeEntry(vivarium, user, 'pruning', '2026-01-10T18:00:00Z')
    const cover = await writeFiles(await storeCover(vivarium, { logEntryId: entry.id, ...FRAMING }))
    const refuse = async () => {
      const path = `/photos/${cover.id}`
      const hiding = await changePhoto(client, member, vivarium, 'put', `${path}/gallery`, {
        inGallery: false,
      })
      hiding.assertFlashMessage('notification', OWNER_ONLY)
      const deletion = await changePhoto(client, member, vivarium, 'delete', path)
      deletion.assertFlashMessage('notification', OWNER_ONLY)
    }

    await refuse()
    await deleteEntry(client, member, vivarium, entry.id)

    assert.isNull(await LogEntry.find(entry.id))
    await refuse()
    await cover.refresh()
    assert.deepInclude(cover.serialize(), {
      logEntryId: null,
      isCover: true,
      inGallery: true,
      ...FRAMING,
    })
    assert.lengthOf(await filesOf(vivarium), 2)
  })

  test('LPH-17 a refused deletion of an entry keeps it with its photos and their files', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const neons = await storeInhabitant(vivarium, { species: 'Neon tetra' })
    const arrival = await storeMovement(neons, '2026-01-10T18:00:00Z', 'arrival', 5)
    const death = await storeMovement(neons, '2026-01-11T18:00:00Z', 'death', 5)
    for (const entry of [arrival, death]) {
      const [photo] = await attach(entry, 1)
      await writeFiles(photo)
    }
    const rows = async () => {
      const photos = await photosOf(vivarium)
      return photos.map((photo) => photo.serialize())
    }
    const before = await rows()
    const refuse = async (entry: LogEntry) => {
      const response = await deleteEntry(client, user, vivarium, entry.id)
      assert.equal(response.flashMessage('notification').type, 'error')
      assert.isNotNull(await LogEntry.find(entry.id))
      assert.deepEqual(await rows(), before)
      assert.lengthOf(await filesOf(vivarium), 4)
    }

    await refuse(arrival)
    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    await refuse(death)
  })

  test('LPH-21 the changes of an attached photo emit no business event, and its entry a single one', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const events = fakeEvents()

    await postEntry(client, user, vivarium, {
      category: 'pruning',
      occurredAt: '2026-01-10T18:00',
    })
    assert.lengthOf(events.emitted(), 1)

    const entry = await LogEntry.firstOrFail()
    const added = await sendPhoto(client, user, vivarium, await webp(), { logEntryId: entry.id })
    added.assertStatus(201)
    const [photo] = await photosOf(vivarium)
    const path = `/photos/${photo.id}`
    await changePhoto(client, user, vivarium, 'put', path, { caption: 'Algae' })
    await changePhoto(client, user, vivarium, 'put', `${path}/gallery`, { inGallery: true })
    await changePhoto(client, user, vivarium, 'put', `${path}/gallery`, { inGallery: false })
    await changePhoto(client, user, vivarium, 'delete', path)

    assert.isEmpty(await photosOf(vivarium))
    assert.lengthOf(events.emitted(), 1)
  })
})
