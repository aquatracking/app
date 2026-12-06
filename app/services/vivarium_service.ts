import { DateTime } from 'luxon'
import type User from '#models/user'
import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import type { Infer } from '@vinejs/vine/types'
import { ReadingService } from '#services/reading_service'
import { LogEntryService } from '#services/log_entry_service'
import type { createVivariumValidator, updateVivariumValidator } from '#validators/vivarium'
import { TrackedMeasureService } from '#services/tracked_measure_service'

/**
 * Operations on vivariums callable outside HTTP
 * (docs/features/04-vivariums.md). The caller authorizes with
 * VivariumPolicy.
 */
@inject()
export class VivariumService {
  constructor(
    protected trackedMeasureService: TrackedMeasureService,
    protected readingService: ReadingService,
    protected logEntryService: LogEntryService
  ) {}

  /**
   * Creates a vivarium of the user with the default tracked measures of
   * its profile, in one transaction (docs/features/05-tracked-measures.md).
   */
  async create(user: User, data: Infer<typeof createVivariumValidator>) {
    return db.transaction(async (trx) => {
      const vivarium = await Vivarium.create({ ...data, userId: user.id }, { client: trx })
      await this.trackedMeasureService.createDefaults(vivarium, trx)
      return vivarium
    })
  }

  /**
   * Saves the form of the vivarium. Refused when it was archived after
   * the request was authorized (Vivarium.lockUnarchived).
   *
   * @throws ArchivedVivariumException when it was archived meanwhile
   */
  async update(vivarium: Vivarium, data: Infer<typeof updateVivariumValidator>) {
    await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      await vivarium.useTransaction(trx).merge(data).save()
    })
  }

  /**
   * Instant of the oldest measure or log entry of the vivarium, the
   * older of the two, in the given time zone, null without any: its local
   * date is the latest set-up date allowed (docs/features/06-measures.md,
   * docs/features/13-log.md).
   */
  async firstMeasureOrLogEntryIn(vivarium: Vivarium, timezone: string) {
    const instants = [
      await this.readingService.firstMeasuredAt(vivarium),
      await this.logEntryService.firstOccurredAt(vivarium),
    ].filter((instant) => instant !== null)
    return instants.length > 0 ? DateTime.min(...instants)!.setZone(timezone) : null
  }

  /**
   * Archives the vivarium: it leaves the home page and becomes read-only.
   * Updating its row locks it for writing: the archiving waits for the
   * changes under way (readings, log entries, tracked measures, form, image), which hold a
   * lock on it, and those that come after find it archived
   * (Vivarium.lockUnarchived).
   */
  async archive(vivarium: Vivarium) {
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()
  }

  /**
   * Puts an archived vivarium back in service.
   */
  async unarchive(vivarium: Vivarium) {
    vivarium.archivedAt = null
    await vivarium.save()
  }
}
