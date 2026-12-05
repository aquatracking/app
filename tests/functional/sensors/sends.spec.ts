import { test } from '@japa/runner'
import { expectStatus } from '#tests/helpers/assistants'
import { DateTime } from 'luxon'
import Device from '#models/device'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import app from '@adonisjs/core/services/app'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  createDevice,
  freezeNow,
  reload,
  rowCount,
  sendMeasures,
  sourcedMeasuresOf,
  unfreezeNow,
  attributeOf,
} from '#tests/helpers/devices'

const NOW = '2026-01-15T18:42:37.512Z'
const MINUTE = '2026-01-15T18:42:00Z'

test.group('Sends of the sensors', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => unfreezeNow())

  test('SNS-7 a valid send stores a measure of the sensor at the minute, rounded, shown on the tile', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device, token } = await createDevice(vivarium)
    freezeNow(NOW)

    const response = await sendMeasures(client, token, {
      measures: [{ type: 'temperature', value: 25.3456 }],
    })

    response.assertStatus(200)
    assert.deepEqual(response.body(), {
      measuredAt: '2026-01-15T18:42:00.000Z',
      measures: [{ type: 'temperature', status: 'stored', value: 25.3 }],
    })
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [`${MINUTE} temperature=25.3 Thermometer`])
    const stored = await db.from('measures').where('device_id', device.id).first()
    assert.equal(stored.source, 'device')
    const refreshed = await reload(device)
    assert.equal(refreshed.lastStatus, 'accepted')
    assert.isNull(refreshed.lastRejections)

    unfreezeNow()
    const dashboard = await client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)
    const [tile] = dashboard.inertiaProps.tiles as {
      last: { value: number }
      lastSource: unknown
    }[]
    assert.equal(tile.last.value, 25.3)
    assert.deepEqual(tile.lastSource, { source: 'device', deviceName: 'Thermometer' })
  })

  test('SNS-8 the last send of a minute wins, from the same sensor or another one', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { token } = await createDevice(vivarium, 'First')
    const { token: other } = await createDevice(vivarium, 'Second')
    freezeNow(NOW)

    await sendMeasures(client, token, { measures: [{ type: 'temperature', value: 25 }] })
    await sendMeasures(client, token, { measures: [{ type: 'temperature', value: 25.5 }] })
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [`${MINUTE} temperature=25.5 First`])

    const response = await sendMeasures(client, other, {
      measures: [{ type: 'temperature', value: 26 }],
    })
    response.assertStatus(200)
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [`${MINUTE} temperature=26 Second`])
  })

  test('SNS-9 without token, with an unknown one or that of a disabled sensor: 401, nothing changes', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { device, token } = await createDevice(vivarium)
    const { device: disabled, token: disabledToken } = await createDevice(vivarium, 'Old')
    await disabled.merge({ disabledAt: DateTime.now() }).save()
    const body = { measures: [{ type: 'temperature', value: 25 }] }

    for (const sent of [null, 'aqd_unknown.token', token.replace(/.$/, 'x'), disabledToken]) {
      const response = await sendMeasures(client, sent, body)
      response.assertStatus(401)
    }
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [])
    for (const unchanged of [device, disabled]) {
      assert.isNull(await attributeOf(unchanged, 'lastSentAt'))
    }
  })

  test('SNS-10 a measure of an untracked type is refused, the others stored, the last send is partial', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    user.locale = 'fr'
    await user.save()
    const { device, token } = await createDevice(vivarium)
    freezeNow(NOW)

    const response = await sendMeasures(client, token, {
      measures: [
        { type: 'temperature', value: 25.3 },
        { type: 'humidity', value: 81 },
      ],
    })

    response.assertStatus(200)
    assert.deepEqual(response.body().measures, [
      { type: 'temperature', status: 'stored', value: 25.3 },
      {
        type: 'humidity',
        status: 'rejected',
        reason: 'not_tracked',
        message: "Le paramètre Humidité n'est pas suivi sur ce bac.",
      },
    ])
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [`${MINUTE} temperature=25.3 Thermometer`])
    const refreshed = await reload(device)
    assert.equal(refreshed.lastStatus, 'partial')
    assert.deepEqual(refreshed.lastRejections, [{ type: 'humidity', reason: 'not_tracked' }])

    unfreezeNow()
    user.locale = 'en'
    await user.save()
    const page = await client.get(`/vivariums/${vivarium.id}/devices`).loginAs(user)
    assert.include(page.text(), 'partly refused')
    assert.include(page.text(), 'The parameter Humidity is not tracked on this tank.')
  })

  test('SNS-10 a send with every measure refused answers 422, stores nothing, the last send is rejected', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { device, token } = await createDevice(vivarium)

    const response = await sendMeasures(client, token, {
      measures: [
        { type: 'temperature', value: 99 },
        { type: 'humidity', value: 81 },
      ],
    })

    response.assertStatus(422)
    assert.deepEqual(
      response.body().measures.map(({ reason }: { reason: string }) => reason),
      ['out_of_bounds', 'not_tracked']
    )
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [])
    const refreshed = await reload(device)
    assert.equal(refreshed.lastStatus, 'rejected')
    assert.deepEqual(refreshed.lastRejections, [
      { type: 'temperature', reason: 'out_of_bounds' },
      { type: 'humidity', reason: 'not_tracked' },
    ])
  })

  test('SNS-11 a valid JSON in a wrong format answers 422 and records invalid_body', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device, token } = await createDevice(vivarium)
    const bodies = [
      {},
      { measures: [] },
      { measures: Array.from({ length: 21 }, () => ({ type: 'temperature', value: 25 })) },
      {
        measures: [
          { type: 'temperature', value: 25 },
          { type: 'temperature', value: 26 },
        ],
      },
      { measures: [{ type: 'unknown', value: 25 }] },
      { measures: [{ type: 'temperature', value: '25.3' }] },
    ]

    for (const body of bodies) {
      const response = await sendMeasures(client, token, body)
      response.assertStatus(422)
      assert.equal(response.body().error, 'invalid_body', JSON.stringify(body))
    }
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [])
    const refreshed = await reload(device)
    assert.equal(refreshed.lastStatus, 'rejected')
    assert.deepEqual(refreshed.lastRejections, [{ reason: 'invalid_body' }])
  })

  test('SNS-11 a malformed JSON answers 400 without changing the last send', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { device, token } = await createDevice(vivarium)

    const response = await client
      .post('/api/device/measures')
      .header('authorization', `Bearer ${token}`)
      .type('json')
      .unsafeJson('{"measures": [')

    response.assertStatus(400)
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [])
    assert.isNull(await attributeOf(device, 'lastSentAt'))
  })

  test('SNS-12 a send on an archived vivarium is refused as a whole; after unarchiving, the token works', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { device, token } = await createDevice(vivarium)
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()
    const body = { measures: [{ type: 'temperature', value: 25 }] }

    const refused = await sendMeasures(client, token, body)
    refused.assertStatus(422)
    assert.deepEqual(refused.body().measures, [
      {
        type: 'temperature',
        status: 'rejected',
        reason: 'vivarium_archived',
        message: 'The tank is archived.',
      },
    ])
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [])
    assert.deepEqual(await attributeOf(device, 'lastRejections'), [
      { type: 'temperature', reason: 'vivarium_archived' },
    ])

    vivarium.archivedAt = null
    await vivarium.save()
    expectStatus(await sendMeasures(client, token, body), 200)
  })

  test('SNS-13 beyond 60 sends per minute of a sensor: 429 with Retry-After, the send is not processed', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { device, token } = await createDevice(vivarium)
    const { token: other } = await createDevice(vivarium, 'Other')
    const body = { measures: [{ type: 'temperature', value: 25 }] }
    for (let send = 0; send < 60; send++) {
      expectStatus(await sendMeasures(client, token, body), 200)
    }
    await Device.query().where('id', device.id).update({ last_sent_at: null })

    const limited = await sendMeasures(client, token, body)
    limited.assertStatus(429)
    assert.isDefined(limited.header('retry-after'))
    assert.isNull(await attributeOf(device, 'lastSentAt'))
    expectStatus(await sendMeasures(client, other, body), 200)
  })

  test('SNS-13 beyond 30 failed authentications per minute, the IP is refused even with a valid token', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { token } = await createDevice(vivarium)
    const body = { measures: [{ type: 'temperature', value: 25 }] }
    for (let attempt = 0; attempt < 30; attempt++) {
      expectStatus(await sendMeasures(client, 'aqd_unknown', body), 401)
    }

    const limited = await sendMeasures(client, token, body)
    limited.assertStatus(429)
    assert.isAbove(Number(limited.header('retry-after')), 0)
  })

  test('SNS-13 the sends of a disabled sensor do not count as failed authentications', async ({
    client,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { token } = await createDevice(vivarium)
    const { device: disabled, token: disabledToken } = await createDevice(vivarium, 'Old')
    await disabled.merge({ disabledAt: DateTime.now() }).save()
    const body = { measures: [{ type: 'temperature', value: 25 }] }
    for (let attempt = 0; attempt < 35; attempt++) {
      expectStatus(await sendMeasures(client, disabledToken, body), 401)
    }

    expectStatus(await sendMeasures(client, token, body), 200)
  })

  test('SNS-14 a send needs no session nor CSRF token, and a session alone cannot send', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { token } = await createDevice(vivarium)
    const body = { measures: [{ type: 'temperature', value: 25 }] }

    expectStatus(await sendMeasures(client, token, body), 200)
    const withSession = await client
      .post('/api/device/measures')
      .json(body)
      .withCsrfToken()
      .loginAs(user)
    withSession.assertStatus(401)
    assert.lengthOf(await sourcedMeasuresOf(vivarium), 1)
  })

  test('SNS-15 a send on a minute with a manual measure of the type is ignored, the manual one stays', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device, token } = await createDevice(vivarium)
    await storeMeasures(vivarium, MINUTE, { temperature: 24 })
    freezeNow(NOW)

    const response = await sendMeasures(client, token, {
      measures: [
        { type: 'temperature', value: 25 },
        { type: 'ph', value: 7.2 },
      ],
    })

    response.assertStatus(200)
    assert.deepEqual(response.body().measures, [
      {
        type: 'temperature',
        status: 'ignored',
        reason: 'manual_exists',
        value: 25,
        message: 'A reading of the parameter Temperature already exists at this minute.',
      },
      { type: 'ph', status: 'stored', value: 7.2 },
    ])
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      `${MINUTE} ph=7.2 Thermometer`,
      `${MINUTE} temperature=24 manual`,
    ])
    assert.equal(await attributeOf(device, 'lastStatus'), 'accepted')
  })

  test('SNS-27 the start date is checked in the time zone of the owner, and bounds after rounding', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Pacific/Auckland' }).create()
    const vivarium = await VivariumFactory.merge({
      userId: owner.id,
      startedOn: DateTime.fromISO('2026-03-05'),
    }).create()
    const service = await app.container.make(TrackedMeasureService)
    await service.add(vivarium, 'ph')
    const { token } = await createDevice(vivarium)

    freezeNow('2026-03-04T10:30:00Z')
    const early = await sendMeasures(client, token, { measures: [{ type: 'ph', value: 7 }] })
    early.assertStatus(422)
    assert.equal(early.body().measures[0].reason, 'before_start')

    freezeNow('2026-03-04T11:30:00Z')
    const response = await sendMeasures(client, token, {
      measures: [{ type: 'ph', value: 14.004 }],
    })
    response.assertStatus(200)
    assert.deepEqual(response.body().measures, [{ type: 'ph', status: 'stored', value: 14 }])

    freezeNow('2026-03-04T11:31:00Z')
    const refused = await sendMeasures(client, token, {
      measures: [{ type: 'ph', value: 14.005 }],
    })
    refused.assertStatus(422)
    assert.equal(refused.body().measures[0].reason, 'out_of_bounds')
    assert.deepEqual(await sourcedMeasuresOf(vivarium), ['2026-03-04T11:30:00Z ph=14 Thermometer'])
    assert.equal(await rowCount('measures', 'vivarium_id', vivarium.id), 1)
  })
})
