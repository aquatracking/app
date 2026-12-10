import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Device, { type DeviceRejection, type DeviceRejectionReason } from '#models/device'
import Measure from '#models/measure'
import Vivarium from '#models/vivarium'
import MeasureType from '#models/measure_type'
import TrackedMeasure from '#models/tracked_measure'
import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import type { Infer } from '@vinejs/vine/types'
import { errors as lucidErrors } from '@adonisjs/lucid'
import { MeasureTypeCatalog } from '#catalog/measure_types'
import type { deviceSendValidator } from '#validators/device'
import ArchivedVivariumException from '#exceptions/archived_vivarium_exception'
import DeviceMeasuresReceived from '#events/device_measures_received'
import DeviceMeasureDeleted from '#events/device_measure_deleted'
import DeviceMeasuresPurged from '#events/device_measures_purged'

export type DeviceSendData = Infer<typeof deviceSendValidator>

/**
 * What became of one measure of a send (docs/features/12-sensors.md).
 */
export type DeviceMeasureResult =
  | { type: string; status: 'stored'; value: number }
  | { type: string; status: 'ignored'; reason: 'manual_exists'; value: number }
  | { type: string; status: 'rejected'; reason: DeviceRejectionReason }

/**
 * Measures of the sensors per page of the history.
 */
const DEVICE_MEASURES_PER_PAGE = 50

/**
 * Measures sent by the sensors, callable outside HTTP
 * (docs/features/12-sensors.md, ADR 0010). The caller authenticates the
 * sensor, or authorizes the user with VivariumPolicy. A change that
 * writes or deletes at least one measure emits its event once committed
 * (docs/features/16-live-updates.md).
 */
@inject()
export class DeviceMeasureService {
  constructor(protected catalog: MeasureTypeCatalog) {}

  /**
   * Records a send of an active sensor, received now: each measure at
   * the minute of reception, rounded to the decimals of its type, then
   * refused (not tracked, out of bounds), ignored (a manual measure of the
   * type at this minute) or stored, over a measure of a sensor there.
   * The whole send is refused on an archived vivarium, or before its
   * set-up date in the time zone of its owner. Records the result as the
   * last send of the sensor.
   *
   * Returns null, without recording anything, when the sensor was
   * disabled or deleted meanwhile: the transaction locks it, as it locks
   * the vivarium, and reads it again.
   */
  async receive(device: Device, data: DeviceSendData, now = DateTime.now()) {
    const measuredAt = now.toUTC().startOf('minute')
    const vivarium = await Vivarium.query()
      .where('id', device.vivariumId)
      .preload('owner')
      .firstOrFail()

    const results = await db.transaction(async (trx): Promise<DeviceMeasureResult[] | null> => {
      const current = await Device.query({ client: trx }).where('id', device.id).forShare().first()
      if (!current || current.isDisabled) {
        return null
      }

      const refuseAll = (reason: DeviceRejectionReason) =>
        data.measures.map(({ type }) => ({ type, status: 'rejected' as const, reason }))

      try {
        await vivarium.lockUnarchived(trx)
      } catch (error) {
        if (error instanceof ArchivedVivariumException) {
          return refuseAll('vivarium_archived')
        }
        throw error
      }
      const localDate = measuredAt.setZone(vivarium.owner.timezone).toISODate()!
      if (localDate < vivarium.startedOn.toISODate()!) {
        return refuseAll('before_start')
      }

      const tracked = await TrackedMeasure.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .preload('measureType')
      const trackedTypes = new Map(
        tracked.map(({ measureType }) => [measureType.code, measureType])
      )

      const outcomes: DeviceMeasureResult[] = []
      const toWrite: { type: MeasureType; value: number }[] = []
      for (const { type, value } of data.measures) {
        const measureType = trackedTypes.get(type)
        if (!measureType) {
          outcomes.push({ type, status: 'rejected', reason: 'not_tracked' })
          continue
        }
        const { min, max, decimals } = this.catalog.find(type)!
        const rounded = roundHalfUp(value, decimals)
        if (rounded < min || rounded > max) {
          outcomes.push({ type, status: 'rejected', reason: 'out_of_bounds' })
          continue
        }
        toWrite.push({ type: measureType, value: rounded })
      }

      const written = await Measure.writeOverDevice(
        trx,
        toWrite.map(({ type, value }) => ({
          vivariumId: vivarium.id,
          measureTypeId: type.id,
          value,
          measuredAt,
          deviceId: device.id,
        }))
      )
      for (const { type, value } of toWrite) {
        outcomes.push(
          written.has(type.id)
            ? { type: type.code, status: 'stored', value }
            : { type: type.code, status: 'ignored', reason: 'manual_exists', value }
        )
      }
      return data.measures.map(({ type }) => outcomes.find((outcome) => outcome.type === type)!)
    })

    if (!results) {
      return null
    }
    const rejections: DeviceRejection[] = results
      .filter((result) => result.status === 'rejected')
      .map(({ type, reason }) => ({ type, reason }) as DeviceRejection)
    const kept = results.length - rejections.length
    await device.recordSend(
      rejections.length === 0 ? 'accepted' : kept > 0 ? 'partial' : 'rejected',
      rejections
    )
    if (results.some(({ status }) => status === 'stored')) {
      await DeviceMeasuresReceived.dispatch(vivarium)
    }
    return { measuredAt, results, owner: vivarium.owner }
  }

  /**
   * Records a send refused as a whole because its body does not match the
   * expected format.
   */
  async refuseInvalidBody(device: Device) {
    await device.recordSend('rejected', [{ reason: 'invalid_body' }])
  }

  /**
   * A page of the measures of the sensors of the vivarium, or of one of
   * them, one per line, from the most recent, optionally of one type.
   */
  async history(
    vivarium: Vivarium,
    options: { page: number; deviceId: string | null; code?: string | null; none?: boolean }
  ) {
    const type = options.code ? await MeasureType.findBy('code', options.code) : null
    return Measure.query()
      .where('vivarium_id', vivarium.id)
      .where('source', 'device')
      .if(options.none, (query) => query.whereRaw('false'))
      .if(options.deviceId, (query) => query.where('device_id', options.deviceId!))
      .if(options.code, (query) =>
        type ? query.where('measure_type_id', type.id) : query.whereRaw('false')
      )
      .preload('measureType')
      .preload('device')
      .orderBy('measured_at', 'desc')
      .orderBy('measure_type_id', 'asc')
      .paginate(options.page, DEVICE_MEASURES_PER_PAGE)
  }

  /**
   * Deletes one measure of a sensor of the vivarium.
   *
   * @throws E_ROW_NOT_FOUND when it is not a measure of a sensor of the vivarium
   * @throws ArchivedVivariumException when it was archived meanwhile
   */
  async destroy(vivarium: Vivarium, measureId: string) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const deleted = await Measure.query({ client: trx })
        .where('id', measureId)
        .where('vivarium_id', vivarium.id)
        .where('source', 'device')
        .delete()
      if (Number(deleted[0]) === 0) {
        throw new lucidErrors.E_ROW_NOT_FOUND()
      }
    })
    await DeviceMeasureDeleted.dispatch(vivarium)
  }

  /**
   * Number of measures of the sensor from "from" to "to" included,
   * optionally of one type: announced before deleting them.
   */
  async countPeriod(device: Device, period: DevicePeriod) {
    const typeId = await this.periodTypeId(period)
    const [row] = await this.periodQuery(db.connection(), device, period, typeId).count(
      '* as total'
    )
    return Number(row.$extras.total)
  }

  /**
   * Deletes the measures of the sensor from "from" to "to" included,
   * optionally of one type, and only them. Returns their number.
   *
   * @throws ArchivedVivariumException when it was archived meanwhile
   */
  async destroyPeriod(vivarium: Vivarium, device: Device, period: DevicePeriod) {
    const typeId = await this.periodTypeId(period)
    const count = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const deleted = await this.periodQuery(trx, device, period, typeId).delete()
      return Number(deleted[0])
    })
    if (count > 0) {
      await DeviceMeasuresPurged.dispatch(vivarium)
    }
    return count
  }

  /**
   * The id of the type of the period: undefined for all types, null for
   * an unknown code, which matches nothing.
   */
  private async periodTypeId({ code }: DevicePeriod) {
    if (!code) return undefined
    const type = await MeasureType.findBy('code', code)
    return type?.id ?? null
  }

  private periodQuery(
    client: QueryClientContract,
    device: Device,
    { from, to }: DevicePeriod,
    typeId: string | null | undefined
  ) {
    const query = Measure.query({ client })
      .where('device_id', device.id)
      .where('measured_at', '>=', from.toISO()!)
      .where('measured_at', '<=', to.toISO()!)
    if (typeId === null) {
      query.whereRaw('false')
    } else if (typeId) {
      query.where('measure_type_id', typeId)
    }
    return query
  }
}

/**
 * A period of the measures of a sensor, bounds included.
 */
export interface DevicePeriod {
  from: DateTime
  to: DateTime
  code?: string | null
}

/**
 * Rounds to "decimals", half up: a sensor cannot adapt to the precision
 * of a type (docs/features/12-sensors.md). The scaled value is cut to 15
 * significant digits first, so that a binary error does not decide:
 * 1.005 rounds to 1.01.
 */
function roundHalfUp(value: number, decimals: number) {
  const factor = 10 ** decimals
  return Math.round(Number((value * factor).toPrecision(15))) / factor
}
