import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type User from '#models/user'
import Measure from '#models/measure'
import type Device from '#models/device'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import app from '@adonisjs/core/services/app'
import MeasureType from '#models/measure_type'
import TrackedMeasure from '#models/tracked_measure'
import type { ApiClient } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { NO_TARGET_RANGE } from '#models/tracked_measure'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { callTool, connectApp } from '#tests/helpers/assistants'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { createDevice, storeDeviceMeasures } from '#tests/helpers/devices'

type Tile = {
  measureType: { code: string }
  status: string | null
  last: { measuredAt: string; value: number } | null
  variation: number | null
  variationPeriod: 'previous' | 'day'
  sparkline: { start: string; points: { measuredAt: string; value: number }[] }
}

/**
 * UTC instant the given number of hours ago, truncated to the minute.
 */
function hoursAgo(hours: number) {
  return DateTime.utc().minus({ hours }).startOf('minute').toISO({ suppressMilliseconds: true })!
}

async function tilesOf(client: ApiClient, user: User, vivarium: Vivarium) {
  const response = await client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)
  return response.inertiaProps.tiles as Tile[]
}

/**
 * Measures of a sensor of a type, one per hour from "fromHours" ago,
 * alternately 24 and 26, inserted at once.
 */
async function hourlyMeasures(device: Device, code: string, count: number, fromHours: number) {
  const type = await MeasureType.findByOrFail('code', code)
  await Measure.createMany(
    Array.from({ length: count }, (_, index) => ({
      vivariumId: device.vivariumId,
      measureTypeId: type.id,
      value: index % 2 === 0 ? 24 : 26,
      measuredAt: DateTime.utc()
        .minus({ hours: fromHours - index })
        .startOf('minute'),
      source: 'device' as const,
      deviceId: device.id,
    }))
  )
}

test.group('Display of the measures of the sensors', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('SNS-18 a last value of a sensor varies against the measure taken 48 h to 24 h before, "over 24 h"', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium)
    await storeMeasures(vivarium, hoursAgo(50), { temperature: 20 })
    await storeMeasures(vivarium, hoursAgo(30), { temperature: 24 })
    await storeDeviceMeasures(device, hoursAgo(20), { temperature: 27 })
    await storeDeviceMeasures(device, hoursAgo(1), { temperature: 25.5 })

    const [tile] = await tilesOf(client, user, vivarium)
    assert.equal(tile.last!.value, 25.5)
    assert.equal(tile.variation, 1.5)
    assert.equal(tile.variationPeriod, 'day')
    const page = await client.get(`/vivariums/${vivarium.id}`).loginAs(user)
    assert.match(
      page.text(),
      /<\/span><\/span>(?:<!--[^>]*-->|\s)*\s(?:<!--[^>]*-->|\s)*<span[^>]*>over 24 h<\/span>/
    )

    const { token } = await connectApp(user)
    const { data } = await callTool(client, token, 'get_vivarium', { vivariumId: vivarium.id })
    const [tracked] = data.trackedMeasures
    assert.equal(tracked.variation, 1.5)
    assert.equal(tracked.variationPeriod, 'day')
    assert.include(tracked.last, { value: 25.5, source: 'device', deviceName: 'Thermometer' })
  })

  test('SNS-18 without a measure 48 h to 24 h before, a last value of a sensor has no variation', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device } = await createDevice(vivarium)
    await storeMeasures(vivarium, hoursAgo(60), { temperature: 20 })
    await storeDeviceMeasures(device, hoursAgo(10), { temperature: 27 })
    await storeDeviceMeasures(device, hoursAgo(1), { temperature: 25.5, ph: 7 })
    await storeMeasures(vivarium, hoursAgo(3), { ph: 6.8 })
    await storeMeasures(vivarium, hoursAgo(0.5), { ph: 7.1 })

    const [temperature, ph] = await tilesOf(client, user, vivarium)
    assert.isNull(temperature.variation)
    assert.equal(temperature.variationPeriod, 'day')
    /**
     * A manual last value keeps the variation against the previous one.
     */
    assert.equal(ph.variation, 0.1)
    assert.equal(ph.variationPeriod, 'previous')

    const { token } = await connectApp(user)
    const { data } = await callTool(client, token, 'get_vivarium', { vivariumId: vivarium.id })
    assert.include(data.trackedMeasures[1].last, { value: 7.1, source: 'manual' })
  })

  test('SNS-19 beyond 100 measures in 30 days, the sparkline gets the averages of 12 hours', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device } = await createDevice(vivarium)
    await hourlyMeasures(device, 'temperature', 240, 245)
    await hourlyMeasures(device, 'ph', 100, 105)

    const countQueries = async () => {
      let queries = 0
      const count = () => queries++
      db.connection().getWriteClient().on('query', count)
      const tiles = await tilesOf(client, user, vivarium)
      db.connection().getWriteClient().off('query', count)
      return { queries, tiles }
    }
    await countQueries()
    const { queries, tiles } = await countQueries()
    const [temperature, ph] = tiles

    assert.isAtMost(temperature.sparkline.points.length, 100)
    assert.isAtLeast(temperature.sparkline.points.length, 20)
    const start = Date.parse(temperature.sparkline.start)
    for (const point of temperature.sparkline.points) {
      assert.equal((Date.parse(point.measuredAt) - start) % (12 * 3600 * 1000), 0)
      assert.isAtLeast(point.value, 24)
      assert.isAtMost(point.value, 26)
    }
    assert.include(
      temperature.sparkline.points.map(({ value }) => value),
      25
    )
    assert.lengthOf(ph.sparkline.points, 100)

    await hourlyMeasures(device, 'ph', 50, 400)
    const after = await countQueries()
    assert.equal(after.queries, queries)
  })

  test('SNS-20 the status of a tile and the badges of the home page count a last value of a sensor', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium)
    const tracked = await TrackedMeasure.query().where('vivarium_id', vivarium.id).firstOrFail()
    const service = await app.container.make(TrackedMeasureService)
    await service.setRangesAndSchedule(vivarium, tracked, {
      ...tracked.schedule,
      ...NO_TARGET_RANGE,
      alertMin: 20,
      targetMin: 24,
      targetMax: 26,
      alertMax: 30,
    })
    await storeMeasures(vivarium, hoursAgo(5), { temperature: 25 })
    await storeDeviceMeasures(device, hoursAgo(1), { temperature: 31 })

    const [tile] = await tilesOf(client, user, vivarium)
    assert.equal(tile.status, 'alert')
    const home = await client.get('/').withInertia().loginAs(user)
    const [card] = home.inertiaProps.vivariums as { statusCounts: { alert: number } }[]
    assert.equal(card.statusCounts.alert, 1)
  })

  test('SNS-28 a last value of a sensor names it on its tile and in the statistics of its chart', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    const { device } = await createDevice(vivarium)
    await storeMeasures(vivarium, hoursAgo(5), { temperature: 24, ph: 7 })
    await storeDeviceMeasures(device, hoursAgo(1), { temperature: 25.5 })

    const sensorLabel = 'Sent by the sensor Thermometer'
    const dashboard = await client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)
    const [temperature, ph] = dashboard.inertiaProps.tiles as {
      lastSource: { source: string; deviceName?: string }
    }[]
    assert.deepEqual(temperature.lastSource, { source: 'device', deviceName: 'Thermometer' })
    assert.deepEqual(ph.lastSource, { source: 'manual' })
    const dashboardPage = await client.get(`/vivariums/${vivarium.id}`).loginAs(user)
    assert.equal(dashboardPage.text().split(sensorLabel).length - 1, 1)

    type Stats = { stats: { lastSource: { source: string; deviceName?: string } } }
    const chart = await client
      .get(`/vivariums/${vivarium.id}/charts/temperature?range=7d`)
      .withInertia()
      .loginAs(user)
    assert.deepEqual((chart.inertiaProps.series as Stats).stats.lastSource, {
      source: 'device',
      deviceName: 'Thermometer',
    })
    const chartPage = await client.get(`/vivariums/${vivarium.id}/charts/temperature`).loginAs(user)
    assert.include(chartPage.text(), sensorLabel)

    const manual = await client
      .get(`/vivariums/${vivarium.id}/charts/ph`)
      .withInertia()
      .loginAs(user)
    assert.deepEqual((manual.inertiaProps.series as Stats).stats.lastSource, { source: 'manual' })
    const manualPage = await client.get(`/vivariums/${vivarium.id}/charts/ph`).loginAs(user)
    assert.notInclude(manualPage.text(), 'Sent by the sensor')
  })
})
