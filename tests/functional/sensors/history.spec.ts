import { test } from '@japa/runner'
import { expectStatus } from '#tests/helpers/assistants'
import { DateTime } from 'luxon'
import Measure from '#models/measure'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import MeasureType from '#models/measure_type'
import type { ApiClient } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import VivariumMember from '#models/vivarium_member'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { fieldErrors, renderedPage, selectedOptions } from '#tests/helpers/responses'
import {
  asUser,
  createDevice,
  sourcedMeasuresOf,
  storeDeviceMeasures,
} from '#tests/helpers/devices'

type DeviceMeasureLine = {
  id: string
  measuredAt: string
  value: number
  measureType: { code: string }
  deviceName: string
}
type Page = { data: DeviceMeasureLine[]; metadata: { currentPage: number; lastPage: number } }

function history(client: ApiClient, user: User, vivarium: Vivarium, qs: Record<string, string>) {
  return client.get(`/vivariums/${vivarium.id}/measures`).qs(qs).withInertia().loginAs(user)
}

const lines = (page: Page) =>
  page.data.map(
    ({ measuredAt, measureType, value, deviceName }) =>
      `${measuredAt} ${measureType.code}=${value} ${deviceName}`
  )

test.group('History of the measures of the sensors', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('SNS-21 the history filtered on the sensors lists one line per measure, with its sensor, by type', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph', 'kh'])
    const { device: first } = await createDevice(vivarium, 'Probe')
    const { device: second } = await createDevice(vivarium, 'Old probe')
    await second.merge({ disabledAt: DateTime.now() }).save()
    await storeDeviceMeasures(first, '2026-01-15T18:00:00Z', { temperature: 25, ph: 7 })
    await storeDeviceMeasures(second, '2026-01-15T18:01:00Z', { temperature: 26 })
    await storeMeasures(vivarium, '2026-01-15T18:00:00Z', { kh: 6 })

    const all = await history(client, user, vivarium, { source: 'devices' })
    assert.deepEqual(lines(all.inertiaProps.deviceMeasures as Page), [
      '2026-01-15T18:01:00Z temperature=26 Old probe',
      '2026-01-15T18:00:00Z temperature=25 Probe',
      '2026-01-15T18:00:00Z ph=7 Probe',
    ])
    assert.deepEqual((all.inertiaProps.readings as { data: unknown[] }).data, [])
    assert.deepEqual(
      (all.inertiaProps.measuredTypes as { code: string }[]).map(({ code }) => code),
      ['temperature', 'ph']
    )

    const disabled = await history(client, user, vivarium, { source: second.id })
    assert.deepEqual(lines(disabled.inertiaProps.deviceMeasures as Page), [
      '2026-01-15T18:01:00Z temperature=26 Old probe',
    ])

    const typed = await history(client, user, vivarium, { source: 'devices', type: 'ph' })
    assert.deepEqual(lines(typed.inertiaProps.deviceMeasures as Page), [
      '2026-01-15T18:00:00Z ph=7 Probe',
    ])

    const unknown = await history(client, user, vivarium, { source: 'unknown' })
    assert.deepEqual((unknown.inertiaProps.deviceMeasures as Page).data, [])

    /**
     * The readings ignore the types measured by a sensor only.
     */
    const readings = await history(client, user, vivarium, {})
    assert.deepEqual(
      (readings.inertiaProps.measuredTypes as { code: string }[]).map(({ code }) => code),
      ['kh']
    )

    const rendered = await client
      .get(`/vivariums/${vivarium.id}/measures`)
      .qs({ source: second.id })
      .loginAs(user)
    assert.deepEqual(selectedOptions(rendered, 'measure-source'), [second.id])
    assert.include(renderedPage(rendered), 'Old probe')
  })

  test('SNS-21 the measures of the sensors come 50 per page; without sensor, no source filter', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const bare = await client.get(`/vivariums/${vivarium.id}/measures`).loginAs(user)
    assert.notInclude(renderedPage(bare), 'id="measure-source"')

    const { device } = await createDevice(vivarium)
    const type = await MeasureType.findByOrFail('code', 'temperature')
    await Measure.createMany(
      Array.from({ length: 55 }, (_, index) => ({
        vivariumId: vivarium.id,
        measureTypeId: type.id,
        value: 25,
        measuredAt: DateTime.fromISO('2026-01-15T18:00:00Z').plus({ minutes: index }),
        source: 'device' as const,
        deviceId: device.id,
      }))
    )

    const first = await history(client, user, vivarium, { source: device.id })
    const firstPage = first.inertiaProps.deviceMeasures as Page
    assert.lengthOf(firstPage.data, 50)
    assert.equal(firstPage.metadata.lastPage, 2)
    const second = await history(client, user, vivarium, { source: device.id, page: '2' })
    assert.lengthOf((second.inertiaProps.deviceMeasures as Page).data, 5)

    const offered = await client.get(`/vivariums/${vivarium.id}/measures`).loginAs(user)
    assert.include(renderedPage(offered), 'id="measure-source"')
  })

  test('SNS-22 a member deletes one measure of a sensor; the other measures of the minute stay', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature', 'ph', 'kh'])
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
    const { device: first } = await createDevice(vivarium, 'Probe')
    const { device: second } = await createDevice(vivarium, 'Other')
    await storeDeviceMeasures(first, '2026-01-15T18:00:00Z', { temperature: 25, ph: 7 })
    await storeDeviceMeasures(second, '2026-01-15T18:00:00Z', { kh: 6 })
    const [manual] = await storeMeasures(vivarium, '2026-01-15T19:00:00Z', { kh: 7 })
    const url = (id: string, on = vivarium) => `/vivariums/${on.id}/device-measures/${id}`

    const target = await Measure.query()
      .where('device_id', first.id)
      .whereHas('measureType', (query) => query.where('code', 'temperature'))
      .firstOrFail()
    const deleted = await asUser(
      client.delete(url(target.id)).qs({ source: 'devices', page: '2' }),
      member,
      vivarium,
      `/vivariums/${vivarium.id}/measures`
    )
    deleted.assertHeader('location', `/vivariums/${vivarium.id}/measures?source=devices&page=2`)
    deleted.assertFlashMessage('notification', { type: 'success', message: 'Measure deleted.' })
    const remaining = await sourcedMeasuresOf(vivarium)
    assert.lengthOf(remaining, 3)
    assert.notInclude(remaining, '2026-01-15T18:00:00Z temperature=25 Probe')

    expectStatus(await asUser(client.delete(url(manual.id)), member, vivarium), 404)
    const other = await vivariumTracking(['kh'], member)
    expectStatus(
      await asUser(client.delete(url(manual.id, other.vivarium)), member, other.vivarium),
      404
    )
    const [foreign] = await storeDeviceMeasures(second, '2026-01-15T20:00:00Z', { kh: 8 })
    expectStatus(
      await asUser(client.delete(url(foreign.id, other.vivarium)), member, other.vivarium),
      404
    )
    assert.lengthOf(await sourcedMeasuresOf(vivarium), 4)
  })

  test('SNS-23 deleting a period of a sensor deletes exactly its measures, as many as announced', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph', 'kh'])
    user.timezone = 'Europe/Paris'
    await user.save()
    const { device } = await createDevice(vivarium, 'Probe')
    const { device: other } = await createDevice(vivarium, 'Other')
    for (const hour of ['09', '10', '11', '12']) {
      await storeDeviceMeasures(device, `2026-01-15T${hour}:00:00Z`, { temperature: 25, ph: 7 })
    }
    await storeDeviceMeasures(other, '2026-01-15T10:00:00Z', { kh: 6 })
    await storeMeasures(vivarium, '2026-01-15T11:00:00Z', { kh: 7 })
    /**
     * 11:00 to 13:00 in Paris: 10:00 to 12:00 UTC, end included.
     */
    const period = { from: '2026-01-15T11:00', to: '2026-01-15T13:00', type: 'temperature' }

    const counted = await client
      .get(`/vivariums/${vivarium.id}/devices`)
      .qs({ ...period, deviceId: device.id })
      .withInertiaPartialReload('devices/index', ['periodCount'])
      .loginAs(user)
    assert.deepEqual(counted.inertiaProps.periodCount, { deviceId: device.id, count: 3 })

    const deleted = await asUser(
      client.delete(`/vivariums/${vivarium.id}/devices/${device.id}/measures`).json(period),
      user,
      vivarium
    )
    deleted.assertHeader('location', `/vivariums/${vivarium.id}/devices`)
    deleted.assertFlashMessage('notification', {
      type: 'success',
      message: '3 measures of Probe deleted.',
    })
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      '2026-01-15T09:00:00Z ph=7 Probe',
      '2026-01-15T09:00:00Z temperature=25 Probe',
      '2026-01-15T10:00:00Z kh=6 Other',
      '2026-01-15T10:00:00Z ph=7 Probe',
      '2026-01-15T11:00:00Z kh=7 manual',
      '2026-01-15T11:00:00Z ph=7 Probe',
      '2026-01-15T12:00:00Z ph=7 Probe',
    ])

    const all = await asUser(
      client
        .delete(`/vivariums/${vivarium.id}/devices/${device.id}/measures`)
        .json({ from: '2026-01-15T00:00', to: '2026-01-16T00:00' }),
      user,
      vivarium
    )
    all.assertHeader('location', `/vivariums/${vivarium.id}/devices`)
    assert.deepEqual(await sourcedMeasuresOf(vivarium), [
      '2026-01-15T10:00:00Z kh=6 Other',
      '2026-01-15T11:00:00Z kh=7 manual',
    ])
  })

  test('SNS-23 a start after the end is refused', async ({ client, assert }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium)
    await storeDeviceMeasures(device, '2026-01-15T10:00:00Z', { temperature: 25 })

    const refused = await asUser(
      client
        .delete(`/vivariums/${vivarium.id}/devices/${device.id}/measures`)
        .json({ from: '2026-01-16T00:00', to: '2026-01-15T00:00' }),
      user,
      vivarium
    )
    assert.deepEqual(fieldErrors(refused, 'to'), ['The end cannot be before the start'])
    assert.lengthOf(await sourcedMeasuresOf(vivarium), 1)
  })
})
