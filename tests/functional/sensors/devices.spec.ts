import { test } from '@japa/runner'
import { expectStatus } from '#tests/helpers/assistants'
import { DateTime } from 'luxon'
import env from '#start/env'
import Device from '#models/device'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import type { ApiClient } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import VivariumMember from '#models/vivarium_member'
import { UserFactory } from '#database/factories/user_factory'
import { vivariumTracking } from '#tests/helpers/measures'
import { fieldErrors, renderedPage, textOf } from '#tests/helpers/responses'
import {
  asUser,
  createDevice,
  reload,
  rowCount,
  sendMeasures,
  storeDeviceMeasures,
  expectHeader,
  expectNotification,
  attributeOf,
} from '#tests/helpers/devices'

type ShownToken = { deviceId: string; deviceName: string; token: string }
type DeviceProps = {
  id: string
  name: string
  disabled: boolean
  lastSentAt: string | null
  lastStatus: string | null
  hasMeasures: boolean
}

const TEMPERATURE = { measures: [{ type: 'temperature', value: 25.3 }] }

function devicesUrl(vivarium: Vivarium, deviceId?: string) {
  return `/vivariums/${vivarium.id}/devices${deviceId ? `/${deviceId}` : ''}`
}

/**
 * Every route of a user on the sensors, on the given sensor.
 */
function routesOf(client: ApiClient, user: User, vivarium: Vivarium, device: Device) {
  const url = devicesUrl(vivarium, device.id)
  const send = (request: ReturnType<ApiClient['get']>) => asUser(request, user, vivarium)
  return {
    create: () => send(client.post(devicesUrl(vivarium)).json({ name: 'Probe' })),
    rename: () => send(client.patch(url).json({ name: 'Renamed' })),
    regenerate: () => send(client.post(`${url}/token`)),
    disable: () => send(client.post(`${url}/disable`)),
    enable: () => send(client.post(`${url}/enable`)),
    destroy: () => send(client.delete(url)),
  }
}

function tokenOf(response: { flashMessages(): Record<string, unknown> }) {
  return (response.flashMessages().deviceToken as ShownToken).token
}

test.group('Sensors', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('SNS-1 the owner creates a sensor, active, never sent, with its token shown once', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])

    const created = await asUser(
      client.post(devicesUrl(vivarium)).json({ name: ' Thermometer ' }),
      user,
      vivarium
    )
    created.assertHeader('location', devicesUrl(vivarium))
    const shown = created.flashMessages().deviceToken as ShownToken
    assert.equal(shown.deviceName, 'Thermometer')
    assert.match(shown.token, /^aqd_/)

    const device = await Device.findByOrFail('vivarium_id', vivarium.id)
    const rows = await db.from('device_access_tokens').where('tokenable_id', device.id)
    assert.lengthOf(rows, 1)
    assert.notInclude(JSON.stringify(rows), shown.token.split('.').at(-1)!)

    const page = await client.get(devicesUrl(vivarium)).withInertia().loginAs(user)
    const props = page.inertiaProps as { devices: DeviceProps[] }
    const html = await client.get(devicesUrl(vivarium)).loginAs(user)
    assert.isUndefined(page.body().flash?.deviceToken)
    assert.deepInclude(props.devices[0], {
      name: 'Thermometer',
      disabled: false,
      lastSentAt: null,
      lastStatus: null,
    })
    assert.notInclude(page.text(), shown.token)
    assert.notInclude(html.text(), shown.token)
    assert.include(textOf(renderedPage(html)), 'Never sent')

    expectStatus(await sendMeasures(client, shown.token, TEMPERATURE), 200)
  })

  test('SNS-2 an empty, too long or taken name is refused; the same name is accepted on another vivarium', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking([])
    const { device } = await createDevice(vivarium, 'Thermometer')
    await device.merge({ disabledAt: DateTime.now() }).save()
    const create = (name: string) =>
      asUser(client.post(devicesUrl(vivarium)).json({ name }), user, vivarium)

    for (const name of ['  ', 'x'.repeat(101), 'THERMOMETER']) {
      const response = await create(name)
      assert.lengthOf(fieldErrors(response, 'name'), 1, name)
    }
    assert.deepEqual(fieldErrors(await create('thermometer'), 'name'), [
      'This name is already used',
    ])
    assert.equal(await rowCount('devices', 'vivarium_id', vivarium.id), 1)

    const other = await vivariumTracking([], user)
    const response = await asUser(
      client.post(devicesUrl(other.vivarium)).json({ name: 'Thermometer' }),
      user,
      other.vivarium
    )
    assert.deepEqual(fieldErrors(response, 'name'), [])
    assert.equal(await rowCount('devices', 'vivarium_id', other.vivarium.id), 1)

    /**
     * Renaming a sensor to its own name, case changed, is not a conflict.
     */
    const renamed = await asUser(
      client.patch(devicesUrl(vivarium, device.id)).json({ name: 'thermometer' }),
      user,
      vivarium
    )
    assert.deepEqual(fieldErrors(renamed, 'name'), [])
    assert.equal(await attributeOf(device, 'name'), 'thermometer')
  })

  test('SNS-3 a disabled sensor is refused, its measures stay; re-enabling gives a new token', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device, token } = await createDevice(vivarium)
    await storeDeviceMeasures(device, '2026-01-15T18:00:00Z', { temperature: 25 })
    const routes = routesOf(client, user, vivarium, device)

    expectHeader(await routes.disable(), 'location', devicesUrl(vivarium))
    assert.isTrue(await attributeOf(device, 'isDisabled'))
    expectStatus(await sendMeasures(client, token, TEMPERATURE), 401)
    assert.equal(await rowCount('measures', 'device_id', device.id), 1)

    const enabled = await routes.enable()
    const newToken = tokenOf(enabled)
    assert.notEqual(newToken, token)
    assert.isFalse(await attributeOf(device, 'isDisabled'))
    expectStatus(await sendMeasures(client, token, TEMPERATURE), 401)
    expectStatus(await sendMeasures(client, newToken, TEMPERATURE), 200)
    assert.equal(await rowCount('device_access_tokens', 'tokenable_id', device.id), 1)
  })

  test('SNS-4 regenerating the token of an active sensor refuses the previous one', async ({
    client,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device, token } = await createDevice(vivarium)

    const regenerated = await routesOf(client, user, vivarium, device).regenerate()
    regenerated.assertHeader('location', devicesUrl(vivarium))

    expectStatus(await sendMeasures(client, token, TEMPERATURE), 401)
    expectStatus(await sendMeasures(client, tokenOf(regenerated), TEMPERATURE), 200)
  })

  test('SNS-4 regenerating the token of a disabled sensor is refused, its token unchanged', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium)
    await device.merge({ disabledAt: DateTime.now() }).save()
    const [before] = await db.from('device_access_tokens').where('tokenable_id', device.id)

    const refused = await routesOf(client, user, vivarium, device).regenerate()

    expectNotification(refused, {
      type: 'error',
      message: 'This sensor is disabled: re-enable it to get a new token.',
    })
    assert.isUndefined(refused.flashMessages().deviceToken)
    const after = await db.from('device_access_tokens').where('tokenable_id', device.id)
    assert.deepEqual(after, [before])
    assert.isTrue(await attributeOf(device, 'isDisabled'))
  })

  test('SNS-5 a sensor without measures is deleted, one with measures is not', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device: unused } = await createDevice(vivarium, 'Unused')
    const { device: used } = await createDevice(vivarium, 'Used')
    await storeDeviceMeasures(used, '2026-01-15T18:00:00Z', { temperature: 25 })

    expectHeader(
      await routesOf(client, user, vivarium, unused).destroy(),
      'location',
      devicesUrl(vivarium)
    )
    assert.isNull(await Device.find(unused.id))

    const refused = await routesOf(client, user, vivarium, used).destroy()
    refused.assertFlashMessage('notification', {
      type: 'error',
      message: 'This sensor has measures: disable it instead, so that they keep naming it.',
    })
    assert.isNotNull(await Device.find(used.id))
    assert.equal(await rowCount('measures', 'device_id', used.id), 1)
  })

  test('SNS-6 a member sees the sensors without token nor guide, and cannot manage them', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature'])
    const { device, token } = await createDevice(vivarium)
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })

    const page = await client.get(devicesUrl(vivarium)).withInertia().loginAs(member)
    page.assertStatus(200)
    const props = page.inertiaProps as Record<string, unknown>
    assert.equal((props.devices as DeviceProps[])[0].name, 'Thermometer')
    assert.isNull(props.guide)
    assert.isUndefined(page.body().flash?.deviceToken)
    assert.isFalse(props.isOwner)

    const routes = routesOf(client, member, vivarium, device)
    for (const action of Object.keys(routes) as (keyof typeof routes)[]) {
      const response = await routes[action]()
      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'Reserved to the owner of the tank.',
      })
    }
    const unchanged = await reload(device)
    assert.equal(unchanged.name, 'Thermometer')
    assert.isFalse(unchanged.isDisabled)
    assert.equal(await rowCount('devices', 'vivarium_id', vivarium.id), 1)
    expectStatus(await sendMeasures(client, token, TEMPERATURE), 200)
  })

  test('SNS-6 every route of the sensors answers 404 to a stranger, and for a sensor of another vivarium', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium)
    const stranger = await UserFactory.create()

    const page = await client.get(devicesUrl(vivarium)).withInertia().loginAs(stranger)
    page.assertStatus(404)
    const routes = routesOf(client, stranger, vivarium, device)
    for (const action of Object.keys(routes) as (keyof typeof routes)[]) {
      expectStatus(await routes[action](), 404)
    }
    const period = await asUser(
      client
        .delete(`${devicesUrl(vivarium, device.id)}/measures`)
        .json({ from: '2026-01-01T00:00', to: '2026-01-02T00:00' }),
      stranger,
      vivarium
    )
    period.assertStatus(404)

    const other = await vivariumTracking([], user)
    const foreign = routesOf(client, user, other.vivarium, device)
    for (const action of ['rename', 'regenerate', 'disable', 'enable', 'destroy'] as const) {
      expectStatus(await foreign[action](), 404)
    }
    assert.equal(await attributeOf(device, 'name'), 'Thermometer')
  })

  test('SNS-24 on an archived vivarium, the page stays readable, only disabling and deleting are accepted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { device } = await createDevice(vivarium, 'Used')
    const { device: unused } = await createDevice(vivarium, 'Unused')
    const measures = await storeDeviceMeasures(device, '2026-01-15T18:00:00Z', { temperature: 25 })
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()

    expectStatus(await client.get(devicesUrl(vivarium)).withInertia().loginAs(user), 200)

    const routes = routesOf(client, user, vivarium, device)
    const refusals = [
      routes.create,
      routes.rename,
      routes.regenerate,
      routes.enable,
      () =>
        asUser(
          client
            .delete(`${devicesUrl(vivarium, device.id)}/measures`)
            .json({ from: '2026-01-15T00:00', to: '2026-01-16T00:00' }),
          user,
          vivarium
        ),
      () =>
        asUser(
          client.delete(`/vivariums/${vivarium.id}/device-measures/${measures[0].id}`),
          user,
          vivarium
        ),
    ]
    for (const refused of refusals) {
      expectNotification(await refused(), {
        type: 'error',
        message: 'This tank is archived: unarchive it to change it.',
      })
    }
    assert.equal(await attributeOf(device, 'name'), 'Used')
    assert.equal(await rowCount('measures', 'device_id', device.id), 1)
    assert.equal(await rowCount('devices', 'vivarium_id', vivarium.id), 2)

    expectHeader(await routes.disable(), 'location', devicesUrl(vivarium))
    assert.isTrue(await attributeOf(device, 'isDisabled'))
    expectHeader(
      await routesOf(client, user, vivarium, unused).destroy(),
      'location',
      devicesUrl(vivarium)
    )
    assert.isNull(await Device.find(unused.id))
  })

  test('SNS-25 the Home Assistant guide has the URL of the instance and the tracked parameters, the token window the token', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    const url = `${env.get('APP_URL')}/api/device/measures`

    const page = await client.get(devicesUrl(vivarium)).withInertia().loginAs(user)
    const guide = (page.inertiaProps as { guide: { url: string; parameters: unknown[] } }).guide
    assert.equal(guide.url, url)
    assert.deepEqual(guide.parameters, [
      { code: 'temperature', unit: '°C' },
      { code: 'ph', unit: '' },
    ])
    const rendered = textOf(renderedPage(await client.get(devicesUrl(vivarium)).loginAs(user)))
    assert.include(rendered, url)
    assert.include(rendered, 'temperature')
    assert.include(rendered, '°C')

    const created = await asUser(
      client.post(devicesUrl(vivarium)).json({ name: 'Thermometer' }),
      user,
      vivarium
    )
    const token = tokenOf(created)
    const shown = await client
      .get(devicesUrl(vivarium))
      .withInertia()
      .withFlashMessages({ deviceToken: created.flashMessages().deviceToken })
      .loginAs(user)
    /**
     * In the flash field of the page, which the client strips from the
     * history: going back never shows the token again.
     */
    assert.equal((shown.body().flash.deviceToken as ShownToken).token, token)
    assert.notInclude(JSON.stringify(shown.inertiaProps), token)
  })
})
