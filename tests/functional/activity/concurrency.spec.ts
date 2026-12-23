import { test } from '@japa/runner'
import Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import type { ApiResponse } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { waitForLockWaiters } from '#tests/helpers/locks'
import { sendDuringArchiving } from '#tests/helpers/vivariums'
import { activityProps, activityUrl } from '#tests/helpers/activity'
import { asUser, createDevice, storeDeviceMeasures } from '#tests/helpers/devices'
import { deleteEntry, entriesOf, postEntry, putEntry, storeEntry } from '#tests/helpers/log'
import {
  deleteReading,
  measuresOf,
  notesOf,
  postReading,
  putReading,
  vivariumTracking,
} from '#tests/helpers/measures'

const AT = '2026-01-15T18:00:00Z'
const ARCHIVED = {
  type: 'error',
  message: 'This tank is archived: unarchive it to change it.',
}

/**
 * Changes of the activity that overlap, on several connections
 * (docs/features/20-activity.md). The database is emptied by truncation
 * rather than rolled back, as a global transaction would merge the
 * connections into one (docs/architecture.md). The truncation also
 * empties the measure type catalog, seeded before each test and again for
 * the other groups.
 */
test.group('Activity on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  group.teardown(() => testUtils.db().seed())

  test(
    'ACT-16 {$self} sent from the page while the vivarium is archived is refused once the archiving is done'
  )
    .with([
      'the creation of an entry',
      'the edit of an entry',
      'the deletion of an entry',
      'the deletion of a measure of a sensor',
      'the deletion of a period of a sensor',
    ] as const)
    .run(async ({ client, assert }, action) => {
      const { user, vivarium } = await vivariumTracking(['temperature'])
      const entry = await storeEntry(vivarium, user, 'note', AT, { comment: 'Cloudy' })
      const { device } = await createDevice(vivarium, 'Probe')
      const [measure] = await storeDeviceMeasures(device, AT, { temperature: 25 })
      const { activity } = await activityProps(client, user, vivarium, { tab: 'log' })
      const note = { category: 'note', occurredAt: '2026-01-15T18:00', comment: 'Changed' }
      const remove = (path: string, period = {}) =>
        asUser(
          client.delete(`/vivariums/${vivarium.id}/${path}`).qs({ activity }).json(period),
          user,
          vivarium,
          activityUrl(vivarium)
        )

      const response = await sendDuringArchiving(vivarium, () => {
        switch (action) {
          case 'the creation of an entry':
            return postEntry(client, user, vivarium, note, { activity })
          case 'the edit of an entry':
            return putEntry(client, user, vivarium, entry.id, note, { activity })
          case 'the deletion of an entry':
            return deleteEntry(client, user, vivarium, entry.id, { activity })
          case 'the deletion of a measure of a sensor':
            return remove(`device-measures/${measure.id}`)
          case 'the deletion of a period of a sensor':
            return remove(`devices/${device.id}/measures`, {
              from: '2026-01-15T00:00',
              to: '2026-01-15T23:59',
            })
        }
      })

      response.assertFlashMessage('notification', ARCHIVED)
      assert.deepEqual(await entriesOf(vivarium), [`${AT} note comment=Cloudy`])
      assert.deepEqual(await measuresOf(vivarium), [`${AT} temperature=25`])
    })

  test('ACT-24 two simultaneous creations at the same minute, of different parameters, keep both notes', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])

    /**
     * Both requests are authorized and validated, then wait for the lock
     * on the vivarium.
     */
    const blocker = await db.transaction()
    let responses: ApiResponse[]
    try {
      await Vivarium.query({ client: blocker }).where('id', vivarium.id).forUpdate().firstOrFail()
      const creations = Promise.all(
        ['ph', 'kh'].map((code) =>
          postReading(client, user, vivarium, {
            measuredAt: '2026-01-15T18:00',
            values: { [code]: '6' },
            note: `Note of ${code}`,
          })
        )
      )
      await waitForLockWaiters(2)
      await blocker.commit()
      responses = await creations
    } finally {
      if (!blocker.isCompleted) {
        await blocker.rollback()
      }
    }

    for (const response of responses) {
      response.assertHeader('location', `/vivariums/${vivarium.id}`)
    }
    assert.deepEqual(await measuresOf(vivarium), [`${AT} kh=6`, `${AT} ph=6`])
    const [note, ...others] = await notesOf(vivarium)
    assert.isEmpty(others)
    assert.sameMembers(note.slice(AT.length + 1).split('\n'), ['Note of ph', 'Note of kh'])
  })

  test('ACT-26 a note {$self} while the vivarium is archived is refused once the archiving is done')
    .with(['created', 'edited', 'deleted'] as const)
    .run(async ({ client, assert }, action) => {
      const { user, vivarium } = await vivariumTracking(['ph'])
      const form = { measuredAt: '2026-01-15T18:00', values: { ph: '7' }, note: 'Unstable' }
      await postReading(client, user, vivarium, form)

      const response = await sendDuringArchiving(vivarium, () => {
        switch (action) {
          case 'created':
            return postReading(client, user, vivarium, { ...form, measuredAt: '2026-01-15T19:00' })
          case 'edited':
            return putReading(client, user, vivarium, AT, { ...form, note: 'Changed' })
          case 'deleted':
            return deleteReading(client, user, vivarium, AT)
        }
      })

      response.assertFlashMessage('notification', ARCHIVED)
      assert.deepEqual(await measuresOf(vivarium), [`${AT} ph=7`])
      assert.deepEqual(await notesOf(vivarium), [`${AT} Unstable`])
    })
})
