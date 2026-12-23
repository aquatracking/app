import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { fieldErrors } from '#tests/helpers/responses'
import {
  asUser,
  createDevice,
  sourcedMeasuresOf,
  storeDeviceMeasures,
} from '#tests/helpers/devices'

test.group('Deletion of a period of a sensor', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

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
      .qs({
        periodDevice: device.id,
        periodFrom: period.from,
        periodTo: period.to,
        periodType: period.type,
      })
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
