import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import LogEntry from '#models/log_entry'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { fieldErrors } from '#tests/helpers/responses'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import {
  deleteEntry,
  entriesOf,
  logEntries,
  logUrl,
  postEntry,
  putEntry,
  storeEntry,
  vivariumWithLog,
} from '#tests/helpers/log'

const AT = '2026-01-15T18:00:00Z'
const WHEN = '2026-01-15T18:00'

test.group('Log entries: edit and deletion', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.teardown(() => unfreezeNow())

  test('LOG-17 changing the category of an entry stores its new fields and empties those it no longer has', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const maintenance = await storeEntry(vivarium, user, 'maintenance', AT, {
      task: 'Rinse the prefilter',
    })
    const noted = await storeEntry(vivarium, user, 'water_change', '2026-01-16T18:00:00Z', {
      volumeLiters: 20,
    })
    const toppedOff = await storeEntry(vivarium, user, 'water_change', '2026-01-17T18:00:00Z', {
      volumeLiters: 20,
    })

    const response = await putEntry(client, user, vivarium, maintenance.id, {
      category: 'product',
      occurredAt: WHEN,
      productName: 'Seachem Prime',
    })
    await putEntry(client, user, vivarium, noted.id, {
      category: 'note',
      occurredAt: '2026-01-16T18:00',
      comment: 'Cloudy water',
    })
    await putEntry(client, user, vivarium, toppedOff.id, {
      category: 'top_off',
      occurredAt: '2026-01-17T18:00',
      volumeLiters: '20',
    })

    response.assertHeader('location', logUrl(vivarium))
    response.assertFlashMessage('notification', { type: 'success', message: 'Entry updated.' })
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z product productName=Seachem Prime',
      '2026-01-16T18:00:00Z note comment=Cloudy water',
      '2026-01-17T18:00:00Z top_off volumeLiters=20',
    ])
  })

  test('LOG-17 a change of category that lacks a required field is refused and leaves the entry unchanged', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const topOff = await storeEntry(vivarium, user, 'top_off', AT)
    const errors = []

    for (const [category, field] of [
      ['water_change', 'volumeLiters'],
      ['note', 'comment'],
      ['maintenance', 'task'],
    ]) {
      const response = await putEntry(client, user, vivarium, topOff.id, {
        category,
        occurredAt: WHEN,
      })
      errors.push(fieldErrors(response, field))
    }

    assert.deepEqual(errors, Array(3).fill(['This field is required']))
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z top_off'])
  })

  test('LOG-4 a field of another category is refused when editing an entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const note = await storeEntry(vivarium, user, 'note', AT, { comment: 'Cloudy water' })

    const response = await putEntry(client, user, vivarium, note.id, {
      category: 'note',
      occurredAt: WHEN,
      comment: 'Clear water',
      volumeLiters: '20',
    })

    assert.deepEqual(fieldErrors(response, 'volumeLiters'), [
      'This field does not apply to this category',
    ])
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z note comment=Cloudy water'])
  })

  test('LOG-18 a member creates, edits and deletes entries, and the author of an entry they edit stays its creator', async ({
    client,
    assert,
  }) => {
    const { user: owner, vivarium } = await vivariumWithLog()
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    const fromOwner = await storeEntry(vivarium, owner, 'note', AT, { comment: 'Cloudy water' })

    await putEntry(client, member, vivarium, fromOwner.id, {
      category: 'note',
      occurredAt: WHEN,
      comment: 'Clear water',
    })
    await fromOwner.refresh()
    assert.equal(fromOwner.comment, 'Clear water')
    assert.equal(fromOwner.authorId, owner.id)

    const created = await postEntry(client, member, vivarium, {
      category: 'pruning',
      occurredAt: '2026-01-16T18:00',
    })
    created.assertHeader('location', `/vivariums/${vivarium.id}`)
    const own = await LogEntry.findByOrFail('category', 'pruning')
    assert.equal(own.authorId, member.id)

    await putEntry(client, member, vivarium, own.id, {
      category: 'pruning',
      occurredAt: '2026-01-16T18:00',
      comment: 'Vallisneria',
    })
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z note comment=Clear water',
      '2026-01-16T18:00:00Z pruning comment=Vallisneria',
    ])

    await deleteEntry(client, member, vivarium, own.id)
    await deleteEntry(client, member, vivarium, fromOwner.id)
    assert.deepEqual(await entriesOf(vivarium), [])
  })

  test('LOG-19 an edit that changes the date follows the date rules of the creation', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    const entry = await storeEntry(vivarium, user, 'pruning', AT)
    const future = DateTime.now().setZone('Europe/Paris').plus({ minutes: 10 })
    const errors = []

    for (const occurredAt of [
      future.toFormat("yyyy-MM-dd'T'HH:mm"),
      '2024-12-31T23:30',
      '2026-03-29T02:30',
    ]) {
      const response = await putEntry(client, user, vivarium, entry.id, {
        category: 'pruning',
        occurredAt,
        comment: 'Changed',
      })
      errors.push(fieldErrors(response, 'occurredAt'))
    }

    assert.deepEqual(errors, [
      ['The date cannot be in the future'],
      ['The date cannot be before the set-up date of the tank'],
      ['This time does not exist in your time zone (change to summer time)'],
    ])
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z pruning'])
  })

  test('LOG-20 an entry at the second occurrence of a repeated hour keeps its instant when its date is not changed', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    freezeNow('2027-11-02T12:00:00Z')
    const entry = await storeEntry(vivarium, user, 'pruning', '2027-10-31T01:30:00Z')
    const [shown] = await logEntries(client, user, vivarium)
    assert.equal(shown.localOccurredAt, '2027-10-31T02:30')

    await putEntry(client, user, vivarium, entry.id, {
      category: 'pruning',
      occurredAt: shown.localOccurredAt,
      comment: 'Vallisneria',
    })

    assert.deepEqual(await entriesOf(vivarium), [
      '2027-10-31T01:30:00Z pruning comment=Vallisneria',
    ])
  })

  test('LOG-20 an entry dated, for its editor, before the set-up date is saved when its date is not changed', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'America/Toronto' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    vivarium.startedOn = DateTime.fromISO('2026-01-15')
    await vivarium.save()
    /**
     * Entered on 2026-01-15 by a member in Paris: 2026-01-14 in Toronto.
     */
    const entry = await storeEntry(vivarium, null, 'pruning', '2026-01-15T03:00:00Z')

    const kept = await putEntry(client, user, vivarium, entry.id, {
      category: 'pruning',
      occurredAt: '2026-01-14T22:00',
      comment: 'Vallisneria',
    })
    kept.assertHeader('location', logUrl(vivarium))
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T03:00:00Z pruning comment=Vallisneria',
    ])

    const moved = await putEntry(client, user, vivarium, entry.id, {
      category: 'pruning',
      occurredAt: '2026-01-14T21:00',
    })
    assert.deepEqual(fieldErrors(moved, 'occurredAt'), [
      'The date cannot be before the set-up date of the tank',
    ])
  })

  test('LOG-21 deleting an entry deletes it and only it; editing or deleting an entry already deleted answers 404', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'pruning', AT)
    await storeEntry(vivarium, user, 'note', AT, { comment: 'Cloudy water' })

    const deleted = await deleteEntry(client, user, vivarium, entry.id)

    deleted.assertHeader('location', logUrl(vivarium))
    deleted.assertFlashMessage('notification', { type: 'success', message: 'Entry deleted.' })
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z note comment=Cloudy water'])

    const again = await deleteEntry(client, user, vivarium, entry.id)
    const edited = await putEntry(client, user, vivarium, entry.id, {
      category: 'pruning',
      occurredAt: WHEN,
    })
    again.assertStatus(404)
    edited.assertStatus(404)
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z note comment=Cloudy water'])
  })

  test('LOG-22 after an edit or a deletion the log comes back with the same filter and page, the previous page once the last one is empty', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const start = DateTime.fromISO('2026-01-01T08:00:00Z', { zone: 'utc' })
    const entries = []
    for (let day = 0; day < 22; day++) {
      entries.push(
        await storeEntry(vivarium, user, 'water_change', start.plus({ days: day }).toISO()!, {
          volumeLiters: 20,
        })
      )
    }
    const [oldest, second] = entries
    const qs = { category: 'water_change', page: 2 }
    const sameView = `${logUrl(vivarium)}?category=water_change&page=2`
    const notification = { type: 'success', message: 'Entry deleted.' }

    const edited = await putEntry(
      client,
      user,
      vivarium,
      oldest.id,
      { category: 'water_change', occurredAt: '2026-01-01T08:00', volumeLiters: '25' },
      qs
    )
    edited.assertHeader('location', sameView)

    const deleted = await deleteEntry(client, user, vivarium, second.id, qs)
    deleted.assertHeader('location', sameView)
    assert.lengthOf(await logEntries(client, user, vivarium, qs), 1)

    /**
     * The only entry of the second page: that page no longer exists.
     */
    const last = await deleteEntry(client, user, vivarium, oldest.id, qs)
    last.assertHeader('location', sameView)
    last.assertFlashMessage('notification', notification)
    /**
     * The notification of the deletion goes on to the page shown.
     */
    const followed = await client
      .get(sameView)
      .withFlashMessages({ notification })
      .withInertia()
      .loginAs(user)
      .redirects(0)
    followed.assertHeader('location', `${logUrl(vivarium)}?category=water_change`)
    followed.assertFlashMessage('notification', notification)
  })
})
