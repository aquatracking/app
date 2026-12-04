import { DateTime, Settings } from 'luxon'
import type User from '#models/user'
import Device from '#models/device'
import Measure from '#models/measure'
import type Vivarium from '#models/vivarium'
import MeasureType from '#models/measure_type'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import { DeviceService } from '#services/device_service'

/**
 * Sensors and their sends, for the tests of docs/features/12-sensors.md.
 */

/**
 * A sensor created on the vivarium, with its token in clear.
 */
export async function createDevice(vivarium: Vivarium, name = 'Thermometer') {
  const service = await app.container.make(DeviceService)
  return service.create(vivarium, name)
}

/**
 * A send of a sensor, with its token or none.
 */
export function sendMeasures(client: ApiClient, token: string | null, body: unknown) {
  const request = client.post('/api/device/measures').json(body)
  return token ? request.header('authorization', `Bearer ${token}`) : request
}

/**
 * Measures of a sensor stored directly, at a UTC instant.
 */
export async function storeDeviceMeasures(
  device: Device,
  measuredAt: string,
  values: Record<string, number>
) {
  const types = await MeasureType.query().whereIn('code', Object.keys(values))
  return Measure.createMany(
    types.map((type) => ({
      vivariumId: device.vivariumId,
      measureTypeId: type.id,
      value: values[type.code],
      measuredAt: DateTime.fromISO(measuredAt, { zone: 'utc' }),
      source: 'device' as const,
      deviceId: device.id,
    }))
  )
}

/**
 * Measures of the vivarium as "<UTC instant> <code>=<value> <source>",
 * the source being "manual" or the name of the sensor, sorted.
 */
export async function sourcedMeasuresOf(vivarium: Vivarium) {
  const measures = await Measure.query()
    .where('vivarium_id', vivarium.id)
    .preload('measureType')
    .preload('device')
  return measures
    .map(
      (measure) =>
        `${measure.measuredAt.toUTC().toISO({ suppressMilliseconds: true })} ${measure.measureType.code}=${measure.value} ${measure.device?.name ?? measure.source}`
    )
    .sort()
}

/**
 * Freezes the clock of the application at a UTC instant; the teardown
 * of the group restores it.
 */
export function freezeNow(instant: string) {
  const millis = DateTime.fromISO(instant, { zone: 'utc' }).toMillis()
  Settings.now = () => millis
}

export function unfreezeNow() {
  Settings.now = () => Date.now()
}

/**
 * A request of a user on the routes of the sensors, as from the sensors
 * page.
 */
export function asUser(
  request: ReturnType<ApiClient['get']>,
  user: User,
  vivarium: Vivarium,
  referer = `/vivariums/${vivarium.id}/devices`
) {
  return request.withInertia().header('referer', referer).withCsrfToken().loginAs(user).redirects(0)
}

export async function reload(device: Device) {
  return Device.findOrFail(device.id)
}

/**
 * Number of rows of a table where a column has a value.
 */
export async function rowCount(table: string, column: string, value: string) {
  const [{ total }] = await db.from(table).where(column, value).count('* as total')
  return Number(total)
}

/**
 * An attribute of the sensor as now in the database.
 */
export async function attributeOf<Key extends keyof Device>(device: Device, key: Key) {
  const fresh = await Device.findOrFail(device.id)
  return fresh[key]
}

/**
 * Assertions on a response, awaited in the argument.
 */
export function expectHeader(response: ApiResponse, name: string, value: string) {
  response.assertHeader(name, value)
}

export function expectNotification(
  response: ApiResponse,
  notification: { type: string; message: string }
) {
  response.assertFlashMessage('notification', notification)
}

export function statusOf(response: ApiResponse) {
  return response.status()
}
