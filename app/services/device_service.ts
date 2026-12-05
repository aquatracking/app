import { DateTime } from 'luxon'
import Device, { DEVICE_TOKENS } from '#models/device'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import { AccessToken } from '@adonisjs/auth/access_tokens'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import DeviceDisabledException from '#exceptions/device_disabled_exception'
import DeviceNameTakenException from '#exceptions/device_name_taken_exception'
import DeviceHasMeasuresException from '#exceptions/device_has_measures_exception'

/**
 * Unique index of the names of the sensors of a vivarium, case ignored.
 */
const NAME_INDEX = 'devices_vivarium_id_name_unique'

/**
 * Sensors of a vivarium and their tokens, callable outside HTTP
 * (docs/features/12-sensors.md). The caller authorizes with
 * VivariumPolicy and validates the name.
 *
 * A sensor has one token at most. A new one replaces the previous in a
 * transaction that locks the sensor: two concurrent replacements leave
 * one token, the one shown last. The token is written here rather than
 * by the access tokens provider of the model, which cannot join a
 * transaction.
 */
export class DeviceService {
  /**
   * Sensors of the vivarium, active then disabled, by name, each with
   * "$extras.hasMeasures": only a sensor without measures is deleted.
   */
  list(vivarium: Vivarium) {
    return Device.query()
      .where('vivarium_id', vivarium.id)
      .select('devices.*')
      .select(
        db.raw(
          'exists (select 1 from measures where measures.device_id = devices.id) as has_measures'
        )
      )
      .orderByRaw('disabled_at is not null')
      .orderByRaw('lower(name)')
  }

  /**
   * Creates an active sensor on the vivarium. Returns it with its token,
   * shown once.
   *
   * @throws ArchivedVivariumException when it was archived meanwhile
   * @throws DeviceNameTakenException when a concurrent request took the name
   */
  async create(vivarium: Vivarium, name: string) {
    return this.withUniqueName(() =>
      db.transaction(async (trx) => {
        await vivarium.lockUnarchived(trx)
        const device = await Device.create({ vivariumId: vivarium.id, name }, { client: trx })
        return { device, token: await this.replaceToken(trx, device) }
      })
    )
  }

  /**
   * @throws ArchivedVivariumException when it was archived meanwhile
   * @throws DeviceNameTakenException when a concurrent request took the name
   */
  async rename(vivarium: Vivarium, device: Device, name: string) {
    await this.withUniqueName(() =>
      db.transaction(async (trx) => {
        await vivarium.lockUnarchived(trx)
        const locked = await this.lock(trx, device)
        locked.name = name
        await locked.useTransaction(trx).save()
      })
    )
  }

  /**
   * Disables the sensor: its token stays, refused, so that its sends do
   * not count as failed authentications.
   */
  async disable(device: Device) {
    if (!device.isDisabled) {
      device.disabledAt = DateTime.now()
      await device.save()
    }
  }

  /**
   * Re-enables a sensor with a new token, shown once; the previous token
   * stays refused. An active sensor just gets a new token.
   *
   * @throws ArchivedVivariumException when it was archived meanwhile
   */
  async enable(vivarium: Vivarium, device: Device) {
    return db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const locked = await this.lock(trx, device)
      locked.disabledAt = null
      await locked.useTransaction(trx).save()
      return this.replaceToken(trx, locked)
    })
  }

  /**
   * Gives an active sensor a new token, shown once: the previous one
   * stops working at once.
   *
   * @throws ArchivedVivariumException when it was archived meanwhile
   * @throws DeviceDisabledException when it is disabled: re-enabling it
   * gives a new token
   */
  async regenerateToken(vivarium: Vivarium, device: Device) {
    return db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx)
      const locked = await this.lock(trx, device)
      if (locked.isDisabled) {
        throw new DeviceDisabledException()
      }
      return this.replaceToken(trx, locked)
    })
  }

  /**
   * Deletes a sensor without measures; one with measures is disabled
   * instead (docs/features/12-sensors.md).
   *
   * @throws DeviceHasMeasuresException when it has measures
   */
  async destroy(device: Device) {
    await db.transaction(async (trx) => {
      const locked = await this.lock(trx, device)
      const measure = await trx.from('measures').where('device_id', device.id).first()
      if (measure) {
        throw new DeviceHasMeasuresException()
      }
      await locked.useTransaction(trx).delete()
    })
  }

  /**
   * Turns a violation of the unique name, by a concurrent creation or
   * renaming after the validation of the name, into an error on the name.
   */
  private async withUniqueName<Result>(write: () => Promise<Result>) {
    try {
      return await write()
    } catch (error) {
      const { code, constraint } = (error ?? {}) as { code?: string; constraint?: string }
      if (code === '23505' && constraint === NAME_INDEX) {
        throw new DeviceNameTakenException()
      }
      throw error
    }
  }

  /**
   * Locks the row of the sensor until the end of the transaction. A send
   * of the sensor, whose measures point to it, waits for it.
   */
  private lock(trx: TransactionClientContract, device: Device) {
    return Device.query({ client: trx }).where('id', device.id).forUpdate().firstOrFail()
  }

  /**
   * Replaces the token of the sensor and returns the new one in clear.
   */
  private async replaceToken(trx: TransactionClientContract, device: Device) {
    const { table, type, prefix, tokenSecretLength } = DEVICE_TOKENS
    await trx.from(table).where('tokenable_id', device.id).delete()

    const transient = AccessToken.createTransientToken(device.id, tokenSecretLength)
    const now = new Date()
    const [{ id }] = await trx
      .table(table)
      .insert({
        tokenable_id: device.id,
        type,
        name: null,
        hash: transient.hash,
        abilities: JSON.stringify(['*']),
        created_at: now,
        updated_at: now,
        last_used_at: null,
        expires_at: null,
      })
      .returning('id')

    const token = new AccessToken({
      identifier: id,
      tokenableId: device.id,
      type,
      prefix,
      secret: transient.secret,
      name: null,
      hash: transient.hash,
      createdAt: now,
      updatedAt: now,
      lastUsedAt: null,
      expiresAt: null,
      abilities: ['*'],
    })
    return token.value!.release()
  }
}
