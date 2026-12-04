import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import type { ApiResponse } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { waitForLockWaiters } from '#tests/helpers/locks'
import { sendDuringArchiving } from '#tests/helpers/vivariums'
import { postReading, vivariumTracking } from '#tests/helpers/measures'
import {
  asUser,
  createDevice,
  freezeNow,
  rowCount,
  sendMeasures,
  sourcedMeasuresOf,
  statusOf,
  unfreezeNow,
} from '#tests/helpers/devices'

/**
 * Runs the requests while a row is locked by another connection, then
 * releases it once they all wait for it, so that they overlap.
 */
async function overlapping(
  lock: string,
  bindings: string[],
  requests: (() => PromiseLike<ApiResponse>)[]
) {
  const blocker = await db.transaction()
  try {
    await blocker.rawQuery(lock, bindings)
    const responses = Promise.all(requests.map((request) => Promise.resolve(request())))
    await waitForLockWaiters(requests.length)
    await blocker.commit()
    return await responses
  } finally {
    if (!blocker.isCompleted) {
      await blocker.rollback()
    }
  }
}

/**
 * Sends and changes of sensors that overlap, on several connections
 * (docs/features/12-sensors.md). Emptied by truncation, as the other
 * tests of concurrency (docs/architecture.md).
 */
test.group('Sensors on several connections', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => unfreezeNow())
  group.teardown(() => testUtils.db().seed())

  test('SNS-3 two simultaneous token renewals leave one token, that of the last one', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium)
    const url = `/vivariums/${vivarium.id}/devices/${device.id}`

    const responses = await overlapping(
      'select id from devices where id = ? for update',
      [device.id],
      [
        () => asUser(client.post(`${url}/token`), user, vivarium),
        () => asUser(client.post(`${url}/token`), user, vivarium),
      ]
    )

    assert.equal(await rowCount('device_access_tokens', 'tokenable_id', device.id), 1)
    const tokens = responses.map(
      (response) => (response.flashMessages().deviceToken as { token: string }).token
    )
    const statuses = await Promise.all(
      tokens.map(async (token) =>
        statusOf(
          await sendMeasures(client, token, { measures: [{ type: 'temperature', value: 25 }] })
        )
      )
    )
    assert.sameMembers(statuses, [200, 401])
  })

  test('SNS-12 a send that waits for an archiving in progress is refused', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { token } = await createDevice(vivarium)

    const response = await sendDuringArchiving(vivarium, () =>
      sendMeasures(client, token, { measures: [{ type: 'temperature', value: 25 }] })
    )

    response.assertStatus(422)
    assert.equal(response.body().measures[0].reason, 'vivarium_archived')
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [])
  })

  test('SNS-16 a send concurrent with a reading of the same minute and type never fails the reading', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { token } = await createDevice(vivarium)
    freezeNow('2026-01-15T18:00:20Z')

    const [reading, send] = await overlapping(
      'select id from vivariums where id = ? for update',
      [vivarium.id],
      [
        () =>
          postReading(client, user, vivarium, {
            measuredAt: '2026-01-15T18:00',
            values: { temperature: '24' },
          }),
        () => sendMeasures(client, token, { measures: [{ type: 'temperature', value: 25 }] }),
      ]
    )

    reading.assertHeader('location', `/vivariums/${vivarium.id}`)
    reading.assertFlashMessage('notification', {
      type: 'success',
      message: 'Reading saved (1 measure).',
    })
    send.assertStatus(200)
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      '2026-01-15T18:00:00Z temperature=24 manual',
    ])
  })
})
