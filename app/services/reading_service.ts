import { DateTime } from 'luxon'
import TrackedMeasure from '#models/tracked_measure'
import { inject } from '@adonisjs/core'
import Measure from '#models/measure'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import { isUniqueViolation } from '#database/errors'
import { errors as lucidErrors } from '@adonisjs/lucid'
import ReadingNote from '#models/reading_note'
import MeasureType from '#models/measure_type'
import type { Infer } from '@vinejs/vine/types'
import { READING_NOTE_MAX_LENGTH, type readingValidator } from '#validators/reading'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { MeasureTypeCatalog, type MeasureTypeDefinition } from '#catalog/measure_types'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import ReadingConflictException from '#exceptions/reading_conflict_exception'
import ReadingNoteTooLongException from '#exceptions/reading_note_too_long_exception'
import ReadingRecorded from '#events/reading_recorded'
import ReadingCorrected from '#events/reading_corrected'
import ReadingDeleted from '#events/reading_deleted'

/**
 * A reading (docs/CONTEXT.md): the manual measures of a vivarium at one
 * instant, with its note. Not an entity: it exists only through its measures,
 * its note is found by its instant (ADR 0018). The measures of the sensors at
 * the same instant are not part of it (docs/features/12-sensors.md, ADR 0010).
 */
export interface Reading {
  measuredAt: DateTime
  /**
   * In catalog order, with their type preloaded.
   */
  measures: Measure[]
  /**
   * Null without a note.
   */
  note: string | null
}

export type ReadingData = Infer<typeof readingValidator>

/**
 * Source of measures (docs/features/12-sensors.md): the readings, all the
 * sensors, or the id of one sensor.
 */
export type MeasureSource = 'manual' | 'device' | (string & {})

/**
 * Readings per page of the assistants.
 */
const READINGS_PER_PAGE = 20

/**
 * Operations on the readings of a vivarium, callable outside HTTP
 * (docs/features/06-measures.md, ADR 0006). The caller authorizes with
 * VivariumPolicy (an archived vivarium has no reading change; each
 * change checks it again under lock, against a concurrent archiving) and
 * validates the data with "readingValidator", given the catalog entries
 * of "fieldTypes".
 *
 * A reading is created, edited and deleted as a whole, its note included: there
 * is no operation on one measure. The changes of a vivarium run one after the
 * other, under its write lock, so that the notes of two readings that become
 * one are joined without losing any. Each change emits its event once committed
 * (docs/features/16-live-updates.md).
 */
@inject()
export class ReadingService {
  constructor(
    protected catalog: MeasureTypeCatalog,
    protected trackedMeasureService: TrackedMeasureService
  ) {}

  /**
   * Catalog entries of the fields of a reading: the tracked measures in
   * their order, then, when editing, the other types of the reading. A
   * retired type keeps its rules (bounds, decimals).
   */
  async fieldTypes(vivarium: Vivarium, reading?: Reading): Promise<MeasureTypeDefinition[]> {
    const tracked = await this.trackedMeasureService.list(vivarium)
    const codes = tracked.map(({ measureType }) => measureType.code)
    for (const { measureType } of reading?.measures ?? []) {
      if (!codes.includes(measureType.code)) {
        codes.push(measureType.code)
      }
    }
    return codes.map((code) => this.catalog.find(code)!)
  }

  /**
   * Codes of the fields of a reading of each vivarium, its tracked
   * measures in their order, in one query whatever their number: the
   * "Reading" of the lines of the global agenda
   * (docs/features/15-routine.md).
   */
  async fieldCodesOf(vivariums: Vivarium[]) {
    const tracked =
      vivariums.length === 0
        ? []
        : await TrackedMeasure.query()
            .whereIn(
              'tracked_measures.vivarium_id',
              vivariums.map(({ id }) => id)
            )
            .join('measure_types', 'measure_types.id', 'tracked_measures.measure_type_id')
            .select('tracked_measures.vivarium_id', 'measure_types.code')
            .orderBy('tracked_measures.position', 'asc')
    return new Map(
      vivariums.map((vivarium) => [
        vivarium.id,
        tracked
          .filter((row) => row.vivariumId === vivarium.id)
          .map((row) => row.$extras.code as string),
      ])
    )
  }

  /**
   * The catalog entries of codes of measure types.
   */
  definitions(codes: Iterable<string>) {
    return [...new Set(codes)].map((code) => this.catalog.find(code)!)
  }

  /**
   * The reading of the vivarium at an instant, null when it has no
   * manual measure then.
   */
  async find(vivarium: Vivarium, measuredAt: DateTime): Promise<Reading | null> {
    const measures = await this.measuresQuery(vivarium).where('measured_at', measuredAt.toISO()!)
    if (measures.length === 0) {
      return null
    }
    const notes = await this.notesAt(vivarium, [measuredAt])
    return {
      measuredAt,
      measures: this.inCatalogOrder(measures),
      note: notes.get(measuredAt.toMillis()) ?? null,
    }
  }

  /**
   * Creates one measure per value, all at the instant of the reading truncated
   * to the minute, in one transaction, and returns their number. Refused as a
   * whole when one of the types already has a manual measure at this minute:
   * the existing reading is to be edited instead. A measure of a sensor at this
   * minute is replaced (ADR 0010). With other types only at this minute, both
   * readings become one, and their notes too ("joinNote").
   */
  async create(vivarium: Vivarium, data: ReadingData) {
    const measuredAt = data.measuredAt.startOf('minute')
    const values = this.filledValues(data)
    const types = await this.typesByCode(Object.keys(values))

    const count = await this.inTransaction(Object.keys(values), async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      await this.assertFree(trx, vivarium, measuredAt, types)
      await this.write(trx, vivarium, measuredAt, values, types)
      await this.joinNote(trx, vivarium, measuredAt, data.note ?? null)
      return Object.keys(values).length
    })
    await ReadingRecorded.dispatch(vivarium)
    return count
  }

  /**
   * Saves the edited form of a reading, in one transaction: a changed value is
   * updated, a filled empty field creates a measure, an emptied field deletes
   * its measure, and all of them move to the new instant. Moving to a minute
   * that already has a manual measure of one of the types is refused; to a
   * minute with other types only, both readings become one. A note left out of
   * the data is kept, an empty one is deleted; both apply to the note of this
   * reading, before it is joined to the one of the other. A measure of a sensor
   * of one of the types at the new instant is replaced (ADR 0010).
   *
   * @throws E_ROW_NOT_FOUND when the reading no longer exists, deleted or
   * moved since it was read: it is not created again
   */
  async update(vivarium: Vivarium, reading: Reading, data: ReadingData) {
    const measuredAt = data.measuredAt.startOf('minute')
    const values = this.filledValues(data)
    const types = await this.typesByCode(Object.keys(values))

    await this.inTransaction(Object.keys(values), async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      const measures = await this.measuresQuery(vivarium, trx)
        .where('measured_at', reading.measuredAt.toISO()!)
        .forUpdate()
      if (measures.length === 0) {
        throw new lucidErrors.E_ROW_NOT_FOUND()
      }
      const moved = !measuredAt.equals(reading.measuredAt)
      if (moved) {
        await this.assertFree(trx, vivarium, measuredAt, types)
      }

      /**
       * Moved, every kept measure is deleted then written again at the new
       * instant, with its id, over a measure of a sensor there; in place,
       * the kept ones are updated. Emptied fields are deleted.
       */
      const removed = moved
        ? measures
        : measures.filter(({ measureType }) => values[measureType.code] === undefined)
      if (removed.length > 0) {
        await Measure.query({ client: trx })
          .whereIn(
            'id',
            removed.map(({ id }) => id)
          )
          .delete()
      }

      const written: Record<string, number> = {}
      const kept: Record<string, Measure> = {}
      for (const [code, value] of Object.entries(values)) {
        const measure = measures.find(({ measureType }) => measureType.code === code)
        if (measure && !moved) {
          measure.merge({ value })
          await measure.useTransaction(trx).save()
        } else {
          written[code] = value
          if (measure) {
            kept[code] = measure
          }
        }
      }
      await this.write(trx, vivarium, measuredAt, written, types, kept)

      if (moved) {
        const current = await this.takeNote(trx, vivarium, reading.measuredAt)
        const note = data.note === undefined ? current : data.note
        await this.joinNote(trx, vivarium, measuredAt, note)
      } else if (data.note !== undefined) {
        await this.replaceNote(trx, vivarium, measuredAt, data.note)
      }
    })
    await ReadingCorrected.dispatch(vivarium)
  }

  /**
   * Deletes all the manual measures of the reading and its note, not those of the
   * sensors at the same instant. Returns their number.
   */
  async destroy(vivarium: Vivarium, reading: Reading) {
    const count = await db.transaction(async (trx) => {
      await vivarium.lockUnarchived(trx, 'update')
      const deleted = await Measure.query({ client: trx })
        .where('vivarium_id', vivarium.id)
        .where('source', 'manual')
        .where('measured_at', reading.measuredAt.toISO()!)
        .delete()
      await this.takeNote(trx, vivarium, reading.measuredAt)
      return Number(deleted[0])
    })
    if (count > 0) {
      await ReadingDeleted.dispatch(vivarium)
    }
    return count
  }

  /**
   * The readings from "from" included to "to" excluded, the most recent first;
   * with "typeId", those that have a measure of this type, with all their
   * measures (docs/features/20-activity.md).
   */
  async between(
    vivarium: Vivarium,
    { from, to, typeId }: { from: DateTime; to: DateTime; typeId: string | null }
  ): Promise<Reading[]> {
    const measures = await this.measuresQuery(vivarium)
      .where('measured_at', '>=', from.toISO()!)
      .where('measured_at', '<', to.toISO()!)
      .if(typeId, (query) =>
        query.whereIn(
          'measured_at',
          db
            .from('measures')
            .where('vivarium_id', vivarium.id)
            .where('source', 'manual')
            .where('measure_type_id', typeId!)
            .where('measured_at', '>=', from.toISO()!)
            .where('measured_at', '<', to.toISO()!)
            .select('measured_at')
        )
      )
      .orderBy('measured_at', 'desc')
    const byInstant = Map.groupBy(measures, ({ measuredAt }) => measuredAt.toMillis())
    const instants = [...byInstant.values()].map(([{ measuredAt }]) => measuredAt.toUTC())
    const notes = await this.notesAt(vivarium, instants)
    return instants.map((measuredAt) => ({
      measuredAt,
      measures: this.inCatalogOrder(byInstant.get(measuredAt.toMillis())!),
      note: notes.get(measuredAt.toMillis()) ?? null,
    }))
  }

  /**
   * A page of the readings listed by the assistants, from the most recent,
   * never split between two pages. Filtered by type, a reading has only the
   * measure of this type. Optionally limited to readings from "from" included
   * to "to" excluded (the assistants, docs/features/08-mcp.md). A constant
   * number of queries whatever the page size.
   */
  async history(
    vivarium: Vivarium,
    options: { page: number; code?: string | null; from?: DateTime; to?: DateTime }
  ) {
    const type = options.code ? await MeasureType.findBy('code', options.code) : null
    const filtered = !!options.code

    const instants = await db
      .from('measures')
      .where('vivarium_id', vivarium.id)
      .where('source', 'manual')
      /**
       * An unknown code filters out everything.
       */
      .if(filtered, (query) =>
        type ? query.where('measure_type_id', type.id) : query.whereRaw('false')
      )
      .if(options.from, (query) => query.where('measured_at', '>=', options.from!.toISO()!))
      .if(options.to, (query) => query.where('measured_at', '<', options.to!.toISO()!))
      .groupBy('measured_at')
      .orderBy('measured_at', 'desc')
      .select('measured_at')
      .paginate(options.page, READINGS_PER_PAGE)

    const times = instants.all().map((row) => DateTime.fromJSDate(row.measured_at).toUTC())
    const measures =
      times.length === 0
        ? []
        : await this.measuresQuery(vivarium)
            .whereIn(
              'measured_at',
              times.map((time) => time.toISO()!)
            )
            .if(filtered, (query) => query.where('measure_type_id', type!.id))

    const notes = await this.notesAt(vivarium, times)
    const readings: Reading[] = times.map((measuredAt) => ({
      measuredAt,
      measures: this.inCatalogOrder(
        measures.filter((measure) => measure.measuredAt.toMillis() === measuredAt.toMillis())
      ),
      note: notes.get(measuredAt.toMillis()) ?? null,
    }))
    return { readings, meta: instants.getMeta() }
  }

  /**
   * Types with at least one measure of the source on the vivarium, tracked or
   * not, in catalog order: the filters of the activity. The source is the
   * readings ("manual", by default), the sensors ("device"), or one sensor (its
   * id).
   */
  measuredTypes(vivarium: Vivarium, source: MeasureSource = 'manual') {
    return MeasureType.query()
      .whereIn(
        'id',
        db
          .from('measures')
          .where('vivarium_id', vivarium.id)
          .if(
            source === 'manual' || source === 'device',
            (query) => query.where('source', source),
            (query) => query.where('device_id', source)
          )
          .select('measure_type_id')
      )
      .orderBy('position', 'asc')
  }

  /**
   * Instant of the oldest measure of the vivarium, of a reading or of a
   * sensor, null without any: the start date may not follow it.
   */
  async firstMeasuredAt(vivarium: Vivarium) {
    const row = await db
      .from('measures')
      .where('vivarium_id', vivarium.id)
      .min('measured_at as first')
      .first()
    return row?.first ? DateTime.fromJSDate(row.first).toUTC() : null
  }

  /**
   * The manual measures of the vivarium: those of its readings.
   */
  private measuresQuery(vivarium: Vivarium, client?: TransactionClientContract) {
    return Measure.query({ client })
      .where('vivarium_id', vivarium.id)
      .where('source', 'manual')
      .preload('measureType')
  }

  /**
   * The notes of the readings at these instants, by their milliseconds.
   */
  async notesAt(vivarium: Vivarium, instants: DateTime[]) {
    const notes =
      instants.length === 0
        ? []
        : await ReadingNote.query()
            .where('vivarium_id', vivarium.id)
            .whereIn(
              'measured_at',
              instants.map((instant) => instant.toISO()!)
            )
    return new Map(notes.map(({ measuredAt, note }) => [measuredAt.toMillis(), note]))
  }

  /**
   * Gives a note to the reading that joins the one at this instant, if any: the
   * note of the reading already there comes first, two identical notes are kept
   * once.
   */
  private async joinNote(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    measuredAt: DateTime,
    note: string | null
  ) {
    if (note === null) {
      return
    }
    const existing = await ReadingNote.query({ client: trx })
      .where('vivarium_id', vivarium.id)
      .where('measured_at', measuredAt.toISO()!)
      .first()
    const joined = existing && existing.note !== note ? `${existing.note}\n${note}` : note
    if (joined.length > READING_NOTE_MAX_LENGTH) {
      throw new ReadingNoteTooLongException()
    }
    await this.replaceNote(trx, vivarium, measuredAt, joined)
  }

  private async replaceNote(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    measuredAt: DateTime,
    note: string | null
  ) {
    if (note === null) {
      await this.takeNote(trx, vivarium, measuredAt)
      return
    }
    await ReadingNote.updateOrCreate(
      { vivariumId: vivarium.id, measuredAt },
      { note },
      { client: trx }
    )
  }

  /**
   * Deletes the note at this instant and returns it.
   */
  private async takeNote(trx: TransactionClientContract, vivarium: Vivarium, measuredAt: DateTime) {
    const existing = await ReadingNote.query({ client: trx })
      .where('vivarium_id', vivarium.id)
      .where('measured_at', measuredAt.toISO()!)
      .first()
    await existing?.useTransaction(trx).delete()
    return existing?.note ?? null
  }

  /**
   * Writes manual measures at an instant, over the measures of the
   * sensors there; "moved" are the measures of a moved reading, which
   * keep their id, unless they replace a measure of a sensor, whose row
   * they take over. A type left unwritten got a manual measure from a
   * concurrent reading since "assertFree": the change is refused.
   */
  private async write(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    measuredAt: DateTime,
    values: Record<string, number>,
    types: Map<string, MeasureType>,
    moved: Record<string, Measure> = {}
  ) {
    const written = await Measure.writeOverDevice(
      trx,
      Object.entries(values).map(([code, value]) => ({
        vivariumId: vivarium.id,
        measureTypeId: types.get(code)!.id,
        value,
        measuredAt,
        deviceId: null,
        id: moved[code]?.id,
        createdAt: moved[code]?.createdAt,
      }))
    )
    const taken = Object.keys(values).filter((code) => !written.has(types.get(code)!.id))
    if (taken.length > 0) {
      throw new ReadingConflictException(taken)
    }
  }

  private inCatalogOrder(measures: Measure[]) {
    return measures.sort((a, b) => a.measureType.position - b.measureType.position)
  }

  /**
   * The values of the form that are filled, by code.
   */
  private filledValues(data: ReadingData) {
    const values: Record<string, number> = {}
    for (const [code, value] of Object.entries(data.values)) {
      if (value !== null && value !== undefined) {
        values[code] = value
      }
    }
    return values
  }

  private async typesByCode(codes: string[]) {
    const types = codes.length === 0 ? [] : await MeasureType.query().whereIn('code', codes)
    return new Map(types.map((type) => [type.code, type]))
  }

  /**
   * Refuses the reading when one of its types already has a manual
   * measure of the vivarium at this instant.
   */
  private async assertFree(
    trx: TransactionClientContract,
    vivarium: Vivarium,
    measuredAt: DateTime,
    types: Map<string, MeasureType>
  ) {
    if (types.size === 0) {
      return
    }
    const taken = await this.measuresQuery(vivarium, trx)
      .where('measured_at', measuredAt.toISO()!)
      .whereIn(
        'measure_type_id',
        [...types.values()].map(({ id }) => id)
      )
    if (taken.length > 0) {
      throw new ReadingConflictException(this.inCatalogOrder(taken).map((m) => m.measureType.code))
    }
  }

  /**
   * Runs a change of readings in a transaction. A measure inserted concurrently
   * at the same instant violates the unique index: the change is refused like a
   * conflict found beforehand. Only the measures can: the write lock of the
   * vivarium protects its notes.
   */
  private async inTransaction<T>(
    codes: string[],
    callback: (trx: TransactionClientContract) => Promise<T>
  ) {
    try {
      return await db.transaction(callback)
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ReadingConflictException(codes)
      }
      throw error
    }
  }
}
