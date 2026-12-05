import { test } from '@japa/runner'
import { expectStatus } from '#tests/helpers/assistants'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { callTool, connectApp } from '#tests/helpers/assistants'
import {
  deleteReading,
  postReading,
  putReading,
  storeMeasures,
  vivariumTracking,
} from '#tests/helpers/measures'
import { createDevice, sourcedMeasuresOf, storeDeviceMeasures } from '#tests/helpers/devices'

const MINUTE = '2026-01-15T18:00:00Z'
const LOCAL = '2026-01-15T18:00'
const LATER = '2026-01-15T19:00:00Z'

test.group('Readings and sensors', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('SNS-16 a new reading replaces the measure of a sensor of the type at its minute, without conflict', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device } = await createDevice(vivarium)
    await storeDeviceMeasures(device, MINUTE, { temperature: 25, ph: 7.1 })

    const response = await postReading(client, user, vivarium, {
      measuredAt: LOCAL,
      values: { temperature: '24' },
    })

    response.assertHeader('location', `/vivariums/${vivarium.id}`)
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'Reading saved (1 measure).',
    })
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      `${MINUTE} ph=7.1 Thermometer`,
      `${MINUTE} temperature=24 manual`,
    ])
  })

  test('SNS-16 editing a reading that adds the type or moves to the minute of a sensor replaces its measure', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device } = await createDevice(vivarium)
    await storeMeasures(vivarium, MINUTE, { ph: 7 })
    await storeDeviceMeasures(device, MINUTE, { temperature: 25 })
    await storeDeviceMeasures(device, LATER, { temperature: 26, ph: 7.3 })

    const added = await putReading(client, user, vivarium, MINUTE, {
      measuredAt: LOCAL,
      values: { ph: '7', temperature: '24' },
    })
    added.assertHeader('location', `/vivariums/${vivarium.id}/measures`)
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      `${MINUTE} ph=7 manual`,
      `${MINUTE} temperature=24 manual`,
      `${LATER} ph=7.3 Thermometer`,
      `${LATER} temperature=26 Thermometer`,
    ])

    const moved = await putReading(client, user, vivarium, MINUTE, {
      measuredAt: '2026-01-15T19:00',
      values: { ph: '7', temperature: null },
    })
    moved.assertHeader('location', `/vivariums/${vivarium.id}/measures`)
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      `${LATER} ph=7 manual`,
      `${LATER} temperature=26 Thermometer`,
    ])
  })

  test('SNS-16 editing or deleting a reading leaves the measures of the sensors at its minute', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device } = await createDevice(vivarium)
    await storeMeasures(vivarium, MINUTE, { ph: 7 })
    await storeDeviceMeasures(device, MINUTE, { temperature: 25 })

    await putReading(client, user, vivarium, MINUTE, { measuredAt: LOCAL, values: { ph: '7.2' } })
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      `${MINUTE} ph=7.2 manual`,
      `${MINUTE} temperature=25 Thermometer`,
    ])

    const deleted = await deleteReading(client, user, vivarium, MINUTE)
    deleted.assertFlashMessage('notification', {
      type: 'success',
      message: 'Reading deleted (1 measure).',
    })
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [`${MINUTE} temperature=25 Thermometer`])
  })

  test('SNS-16 the "reading" of a minute with only measures of a sensor is not found', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium)
    await storeDeviceMeasures(device, MINUTE, { temperature: 25 })

    expectStatus(
      await putReading(client, user, vivarium, MINUTE, {
        measuredAt: LOCAL,
        values: { temperature: '24' },
      }),
      404
    )
    expectStatus(await deleteReading(client, user, vivarium, MINUTE), 404)
    expectStatus(
      await client
        .get(`/vivariums/${vivarium.id}/readings/${MINUTE}/edit`)
        .withInertia()
        .loginAs(user),
      404
    )
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [`${MINUTE} temperature=25 Thermometer`])
  })

  test('SNS-16 create_reading and update_reading replace the measure of a sensor at their minute', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device } = await createDevice(vivarium)
    await storeDeviceMeasures(device, MINUTE, { temperature: 25, ph: 7.1 })
    const { token } = await connectApp(user)

    const created = await callTool(client, token, 'create_reading', {
      vivariumId: vivarium.id,
      measuredAt: LOCAL,
      values: { temperature: 24 },
    })
    assert.isFalse(created.isError, created.text)

    const updated = await callTool(client, token, 'update_reading', {
      vivariumId: vivarium.id,
      measuredAt: MINUTE,
      values: { temperature: 24, ph: 7 },
    })
    assert.isFalse(updated.isError, updated.text)
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      `${MINUTE} ph=7 manual`,
      `${MINUTE} temperature=24 manual`,
    ])
  })

  test('SNS-17 the history, list_readings and the last reading ignore the measures of the sensors', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium)
    await storeMeasures(vivarium, MINUTE, { temperature: 24 })
    await storeDeviceMeasures(device, LATER, { temperature: 25 })

    const history = await client
      .get(`/vivariums/${vivarium.id}/measures`)
      .withInertia()
      .loginAs(user)
    const readings = (history.inertiaProps.readings as { data: { measuredAt: string }[] }).data
    assert.deepEqual(
      readings.map(({ measuredAt }) => measuredAt),
      [MINUTE]
    )
    assert.isNull(history.inertiaProps.deviceMeasures)

    const home = await client.get('/').withInertia().loginAs(user)
    const [card] = home.inertiaProps.vivariums as { lastMeasuredAt: string | null }[]
    assert.equal(card.lastMeasuredAt, '2026-01-15T18:00:00.000Z')

    const { token } = await connectApp(user)
    const { data: listed } = await callTool(client, token, 'list_readings', {
      vivariumId: vivarium.id,
    })
    assert.equal(listed.totalReadings, 1)
    const { data: vivariums } = await callTool(client, token, 'list_vivariums')
    assert.equal(vivariums.vivariums[0].lastReadingAt.utc, MINUTE)
  })
})
