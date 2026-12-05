import { DateTime } from 'luxon'
import Vivarium from '#models/vivarium'
import { compose } from '@adonisjs/core/helpers'
import { belongsTo } from '@adonisjs/lucid/orm'
import { DeviceSchema } from '#database/schema'
import { withUuidV7 } from '#models/mixins/with_uuid_v7'
import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'

/**
 * Results of the last send of a sensor, mirrored by the
 * "devices_last_status_check" constraint.
 */
export const DEVICE_SEND_STATUSES = ['accepted', 'partial', 'rejected'] as const
export type DeviceSendStatus = (typeof DEVICE_SEND_STATUSES)[number]

/**
 * Reasons why a send, or one of its measures, is refused
 * (docs/features/12-sensors.md). Stable codes, translated where they are
 * shown.
 */
export const DEVICE_REJECTION_REASONS = [
  'not_tracked',
  'out_of_bounds',
  'vivarium_archived',
  'before_start',
  'invalid_body',
] as const
export type DeviceRejectionReason = (typeof DEVICE_REJECTION_REASONS)[number]

/**
 * A refusal of the last send: of one measure, or of the whole send
 * without "type".
 */
export interface DeviceRejection {
  type?: string
  reason: DeviceRejectionReason
}

/**
 * Longest name of a sensor.
 */
export const DEVICE_NAME_MAX_LENGTH = 100

/**
 * Storage of the tokens of the sensors, shared by the provider of the
 * model and DeviceService, which writes them in its transactions.
 */
export const DEVICE_TOKENS = {
  table: 'device_access_tokens',
  type: 'device_access_token',
  prefix: 'aqd_',
  tokenSecretLength: 40,
} as const

/**
 * A sensor (docs/CONTEXT.md): a device that sends the measures of one
 * vivarium, for good, authenticated by its own access token (ADR 0008).
 * Active or disabled; a disabled sensor keeps its token, refused, so
 * that its sends do not count as failed authentications.
 */
export default class Device extends compose(DeviceSchema, withUuidV7) {
  declare lastStatus: DeviceSendStatus | null
  declare lastRejections: DeviceRejection[] | null

  static accessTokens = DbAccessTokensProvider.forModel(Device, DEVICE_TOKENS)

  @belongsTo(() => Vivarium)
  declare vivarium: BelongsTo<typeof Vivarium>

  get isDisabled() {
    return this.disabledAt !== null
  }

  /**
   * Records the result of a send.
   */
  async recordSend(status: DeviceSendStatus, rejections: DeviceRejection[]) {
    this.lastSentAt = DateTime.now()
    this.lastStatus = status
    this.lastRejections = rejections.length > 0 ? rejections : null
    await this.save()
  }
}
