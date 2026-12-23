import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import Vivarium from '#models/vivarium'
import LogEntry from '#models/log_entry'
import type { ApiClient } from '@japa/api-client'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { fieldErrors, renderedButtons, renderedPage } from '#tests/helpers/responses'
import {
  deleteEntry,
  entriesOf,
  logEntries,
  postEntry,
  putEntry,
  storeEntry,
  vivariumWithLog,
} from '#tests/helpers/log'
import { activityPage, activityUrl, renderedEntries } from '#tests/helpers/activity'

const AT = '2026-01-15T18:00:00Z'
const NOTE = { category: 'note', occurredAt: '2026-01-15T18:00', comment: 'Changed' }

function deleteAccount(client: ApiClient, admin: User, target: User) {
  return client
    .delete(`/admin/users/${target.id}`)
    .withInertia()
    .header('referer', '/admin/users')
    .form({ email: target.email })
    .withCsrfToken()
    .loginAs(admin)
    .redirects(0)
}

test.group('Log access', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('LOG-23 a user who is neither owner nor member gets 404 on every route of the log', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'note', AT, { comment: 'Cloudy water' })
    const stranger = await UserFactory.create()

    const responses = [
      await client.get(activityUrl(vivarium)).withInertia().loginAs(stranger),
      await postEntry(client, stranger, vivarium, NOTE),
      await putEntry(client, stranger, vivarium, entry.id, NOTE),
      await deleteEntry(client, stranger, vivarium, entry.id),
    ]

    for (const response of responses) {
      response.assertStatus(404)
    }
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z note comment=Cloudy water'])
  })

  test('LOG-23 an entry of another vivarium named in the URL answers 404 and is neither edited nor deleted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const entry = await storeEntry(other, user, 'note', AT, { comment: 'Cloudy water' })

    const edited = await putEntry(client, user, vivarium, entry.id, NOTE)
    const deleted = await deleteEntry(client, user, vivarium, entry.id)
    const malformed = await deleteEntry(client, user, vivarium, 'not-an-id')

    edited.assertStatus(404)
    deleted.assertStatus(404)
    malformed.assertStatus(404)
    assert.deepEqual(await entriesOf(other), ['2026-01-15T18:00:00Z note comment=Cloudy water'])
  })

  test('ACT-16 the log of an archived vivarium is read-only: no "Add", no entry menu, every change refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const entry = await storeEntry(vivarium, user, 'note', AT, { comment: 'Cloudy water' })
    const writable = await activityPage(client, user, vivarium, { tab: 'log' })
    assert.include(renderedButtons(writable), 'Add')
    assert.include(renderedPage(writable), 'Actions of the')
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()

    const page = await activityPage(client, user, vivarium, { tab: 'log' })
    assert.deepEqual(renderedEntries(page), ['Note 6:00 PM Cloudy water'])
    assert.notInclude(renderedButtons(page), 'Add')
    assert.notInclude(renderedPage(page), 'Actions of the')
    assert.lengthOf(await logEntries(client, user, vivarium), 1)

    for (const response of [
      await postEntry(client, user, vivarium, NOTE),
      await putEntry(client, user, vivarium, entry.id, NOTE),
      await deleteEntry(client, user, vivarium, entry.id),
    ]) {
      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'This tank is archived: unarchive it to change it.',
      })
    }
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z note comment=Cloudy water'])
  })

  test('LOG-25 deleting the account of an owner deletes the log of their vivariums, that of a member or a former member leaves their entries without author', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.merge({ isAdmin: true }).create()
    const { user: owner, vivarium } = await vivariumWithLog()
    const member = await UserFactory.create()
    const former = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    await storeEntry(vivarium, owner, 'pruning', '2026-01-15T16:00:00Z')
    const fromMember = await storeEntry(vivarium, member, 'pruning', '2026-01-15T17:00:00Z')
    const membership = await VivariumMember.create({ vivariumId: vivarium.id, userId: former.id })
    const fromFormer = await storeEntry(vivarium, former, 'pruning', AT)
    await membership.delete()

    await deleteAccount(client, admin, member)
    await deleteAccount(client, admin, former)

    assert.lengthOf(await entriesOf(vivarium), 3)
    await fromMember.refresh()
    await fromFormer.refresh()
    assert.isNull(fromMember.authorId)
    assert.isNull(fromFormer.authorId)

    await deleteAccount(client, admin, owner)
    assert.isNull(await Vivarium.find(vivarium.id))
    assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 0)
  })

  test('LOG-26 the set-up date cannot move after the local date of the oldest entry or measure', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'America/Montreal' }).create()
    const { user, vivarium } = await vivariumTracking(['ph'], owner)
    /**
     * 2026-01-16 at 03:00 UTC is 2026-01-15 in Montreal.
     */
    await storeEntry(vivarium, user, 'pruning', '2026-01-16T03:00:00Z')
    await storeEntry(vivarium, user, 'pruning', '2026-02-01T12:00:00Z')
    await storeMeasures(vivarium, '2026-01-20T12:00:00Z', { ph: 7 })
    const update = (startedOn: string, name = vivarium.name) =>
      client
        .put(`/vivariums/${vivarium.id}`)
        .withInertia()
        .header('referer', `/vivariums/${vivarium.id}/edit`)
        .form({
          name,
          description: '',
          waterType: 'fresh',
          lengthCm: '',
          widthCm: '',
          heightCm: '',
          volumeLiters: '',
          startedOn,
        })
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)

    const refused = await update('2026-01-16')
    assert.deepEqual(fieldErrors(refused, 'startedOn'), [
      'The set-up date cannot be after the first measure or log entry, on Jan 15, 2026',
    ])
    await vivarium.refresh()
    assert.equal(vivarium.startedOn.toISODate(), '2025-01-01')

    const accepted = await update('2026-01-15')
    accepted.assertHeader('location', `/vivariums/${vivarium.id}/edit`)
    await vivarium.refresh()
    assert.equal(vivarium.startedOn.toISODate(), '2026-01-15')

    /**
     * A measure older than the first entry: its date is the bound.
     */
    await storeMeasures(vivarium, '2026-01-10T12:00:00Z', { ph: 7 })
    const bounded = await update('2026-01-12')
    assert.deepEqual(fieldErrors(bounded, 'startedOn'), [
      'The set-up date cannot be after the first measure or log entry, on Jan 10, 2026',
    ])

    /**
     * The stored date, already after the first measure, is kept.
     */
    const kept = await update('2026-01-15', 'Renamed')
    kept.assertHeader('location', `/vivariums/${vivarium.id}/edit`)
    await vivarium.refresh()
    assert.equal(vivarium.name, 'Renamed')
    assert.equal(vivarium.startedOn.toISODate(), '2026-01-15')
  })
})
