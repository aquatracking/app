import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Device from '#models/device'
import Vivarium from '#models/vivarium'
import { redirectToRoutine } from '#helpers/routine_return'
import type User from '#models/user'
import { errors as lucidErrors } from '@adonisjs/lucid'
import { readingValidator } from '#validators/reading'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import ReadingTransformer from '#transformers/reading_transformer'
import VivariumTransformer from '#transformers/vivarium_transformer'
import MeasureTypeTransformer from '#transformers/measure_type_transformer'
import { ReadingService, type Reading, type HistorySource } from '#services/reading_service'
import { historyQs } from '#helpers/history_qs'
import { DeviceMeasureService } from '#services/device_measure_service'
import DeviceMeasureTransformer from '#transformers/device_measure_transformer'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import MeasureTypeDefinitionTransformer from '#transformers/measure_type_definition_transformer'

/**
 * Readings and history of a vivarium (docs/features/06-measures.md). A
 * reading is created, edited and deleted as a whole, identified by its
 * instant in the URL: there is no route for one measure. No change on an
 * archived vivarium.
 */
@inject()
export default class MeasuresController {
  constructor(
    protected readingService: ReadingService,
    protected trackedMeasureService: TrackedMeasureService,
    protected deviceMeasureService: DeviceMeasureService
  ) {}

  /**
   * Saves the reading form of the dashboard, then goes back to it.
   */
  async storeReading({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const data = await request.validateUsing(readingValidator, {
      meta: await this.validationMeta(auth.getUserOrFail().timezone, vivarium),
    })

    const count = await this.readingService.create(vivarium, data)

    session.notify('success', i18n.t('measures.reading.created', { count }))
    if (redirectToRoutine({ request, response }, vivarium)) {
      return
    }
    return response.redirect().toRoute('vivariums.show', { id: vivarium.id })
  }

  /**
   * History: a page of readings, optionally filtered by type ("?type=").
   * With "?source=" ("devices" or the id of a sensor), the measures of
   * the sensors instead, one per line (docs/features/12-sensors.md).
   */
  async index({ params, auth, bouncer, request, inertia }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)

    return inertia.render('measures/index', {
      ...(await this.historyProps(vivarium, request.qs(), auth.getUserOrFail())),
      editedReading: null,
      fields: [],
    })
  }

  /**
   * The history with the form of one of its readings open.
   */
  async editReading({ params, auth, bouncer, request, inertia }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const reading = await this.findReadingOrFail(vivarium, params.measuredAt)
    const fields = await this.readingService.fieldTypes(vivarium, reading)

    return inertia.render('measures/index', {
      ...(await this.historyProps(vivarium, request.qs(), auth.getUserOrFail())),
      editedReading: ReadingTransformer.transform(
        reading,
        auth.getUserOrFail().timezone
      ).useVariant('forEdit'),
      fields: MeasureTypeDefinitionTransformer.transform(fields),
    })
  }

  /**
   * Saves the edited reading, then goes back to the history, with the
   * same filter and page.
   */
  async updateReading({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const reading = await this.findReadingOrFail(vivarium, params.measuredAt)
    const data = await request.validateUsing(readingValidator, {
      meta: await this.validationMeta(auth.getUserOrFail().timezone, vivarium, reading),
    })

    await this.readingService.update(vivarium, reading, data)

    session.notify('success', i18n.t('measures.reading.updated'))
    return response
      .redirect()
      .withQs(false)
      .toRoute('measures.index', { id: vivarium.id }, { qs: historyQs(request.qs()) })
  }

  async destroyReading({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const reading = await this.findReadingOrFail(vivarium, params.measuredAt)

    const count = await this.readingService.destroy(vivarium, reading)

    session.notify('success', i18n.t('measures.reading.deleted', { count }))
    return response
      .redirect()
      .withQs(false)
      .toRoute('measures.index', { id: vivarium.id }, { qs: historyQs(request.qs()) })
  }

  /**
   * The reading of the vivarium at the instant of the URL, or a 404 when
   * it has no measure then.
   */
  private async findReadingOrFail(vivarium: Vivarium, measuredAt: string) {
    const instant = DateTime.fromISO(measuredAt, { zone: 'utc' })
    const reading = instant.isValid ? await this.readingService.find(vivarium, instant) : null
    if (!reading) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }
    return reading
  }

  private async validationMeta(timezone: string, vivarium: Vivarium, reading?: Reading) {
    return {
      timezone,
      startedOn: vivarium.startedOn.toISODate()!,
      editedMeasuredAt: reading?.measuredAt ?? null,
      measureTypes: await this.readingService.fieldTypes(vivarium, reading),
    }
  }

  private async historyProps(vivarium: Vivarium, qs: Record<string, unknown>, user: User) {
    const { type = null, page = 1, source = null } = historyQs(qs)
    const devices = await Device.query()
      .where('vivarium_id', vivarium.id)
      .select('id', 'name')
      .orderByRaw('lower(name)')
    const targetRanges = await this.trackedMeasureService.targetRanges(vivarium)

    /**
     * A source that is neither "devices" nor a sensor of the vivarium
     * lists nothing.
     */
    const known = source === 'devices' || devices.some(({ id }) => id === source)
    const historySource: HistorySource | null = source === null ? 'manual' : known ? source : null
    const measuredTypes = historySource
      ? await this.readingService.measuredTypes(
          vivarium,
          historySource === 'devices' ? 'device' : historySource
        )
      : []

    const readingsPage =
      source === null
        ? await this.readingService.history(vivarium, { page, code: type })
        : { readings: [], meta: undefined }
    const deviceMeasures =
      source !== null
        ? await this.deviceMeasureService.history(vivarium, {
            page,
            code: type,
            deviceId: known ? (source === 'devices' ? null : source) : null,
            none: !known,
          })
        : null

    return {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      readings: ReadingTransformer.paginate(
        readingsPage.readings,
        readingsPage.meta ?? { total: 0, perPage: 20, currentPage: 1, lastPage: 1 },
        user.timezone,
        targetRanges
      ),
      deviceMeasures: deviceMeasures
        ? DeviceMeasureTransformer.paginate(
            deviceMeasures.all(),
            deviceMeasures.getMeta(),
            targetRanges
          )
        : null,
      devices: devices.map(({ id, name }) => ({ id, name })),
      measuredTypes: MeasureTypeTransformer.transform(measuredTypes),
      type,
      source,
    }
  }
}
