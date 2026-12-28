import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import TrackedMeasure from '#models/tracked_measure'
import VivariumPolicy from '#policies/vivarium_policy'
import { WindowProps } from '#helpers/window_props'
import { MeasureTypeCatalog } from '#catalog/measure_types'
import VivariumTransformer from '#transformers/vivarium_transformer'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import MeasureTypeTransformer from '#transformers/measure_type_transformer'
import TrackedMeasureTransformer from '#transformers/tracked_measure_transformer'
import {
  addTrackedMeasureValidator,
  reorderTrackedMeasuresValidator,
  rangesAndScheduleValidator,
} from '#validators/tracked_measure'

/**
 * The tracked measures of a vivarium (docs/features/05-tracked-measures.md).
 * Reserved to the owner (docs/features/11-sharing.md), read-only on an
 * archived vivarium.
 */
@inject()
export default class TrackedMeasuresController {
  constructor(
    protected windowProps: WindowProps,
    protected trackedMeasureService: TrackedMeasureService,
    protected catalog: MeasureTypeCatalog
  ) {}

  async index({ params, auth, bouncer, inertia, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('manage', vivarium)
    await vivarium.load('cover')

    const trackedMeasures = await this.trackedMeasureService.list(vivarium)
    const addableTypes = vivarium.isArchived
      ? []
      : await this.trackedMeasureService.addableTypes(vivarium)

    return inertia.render('tracked_measures/index', {
      vivarium: VivariumTransformer.transform(vivarium, auth.getUserOrFail()).useVariant(
        'forViewer'
      ),
      trackedMeasures: TrackedMeasureTransformer.transform(
        trackedMeasures,
        this.catalog,
        vivarium.waterType
      ),
      addableTypes: MeasureTypeTransformer.transform(addableTypes),
      ...this.windowProps.props({ auth, inertia, i18n }, vivarium),
    })
  }

  async store({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)
    const { code } = await request.validateUsing(addTrackedMeasureValidator, {
      meta: { offeredCodes: this.catalog.offered().map((entry) => entry.code) },
    })

    await this.trackedMeasureService.add(vivarium, code)

    session.notify(
      'success',
      i18n.t('tracked_measures.added', { name: i18n.t(`measure_types.${code}.label`) })
    )
    return response.redirect().toRoute('tracked_measures.index', { id: vivarium.id })
  }

  async reorder({ params, bouncer, request, response }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)
    const { ids } = await request.validateUsing(reorderTrackedMeasuresValidator)

    await this.trackedMeasureService.reorder(vivarium, ids)

    return response.redirect().toRoute('tracked_measures.index', { id: vivarium.id })
  }

  /**
   * Sets the target range, the alert limits and the schedule of a
   * tracked measure (docs/features/10-target-ranges.md,
   * docs/features/14-measure-schedule.md).
   */
  async update({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)
    const trackedMeasure = await this.find(vivarium, params.trackedMeasureId)
    const values = await request.validateUsing(rangesAndScheduleValidator, {
      meta: { measureType: this.catalog.find(trackedMeasure.measureType.code)! },
    })

    await this.trackedMeasureService.setRangesAndSchedule(vivarium, trackedMeasure, values)

    session.notify(
      'success',
      i18n.t('tracked_measures.target_range_saved', {
        name: i18n.t(`measure_types.${trackedMeasure.measureType.code}.label`),
      })
    )
    return response.redirect().toRoute('tracked_measures.index', { id: vivarium.id })
  }

  /**
   * Stops tracking a type. Its measures are kept, its target range and
   * its schedule are lost.
   */
  async destroy({ params, bouncer, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)
    const trackedMeasure = await this.find(vivarium, params.trackedMeasureId)

    await this.trackedMeasureService.remove(vivarium, trackedMeasure)

    session.notify(
      'success',
      i18n.t('tracked_measures.removed', {
        name: i18n.t(`measure_types.${trackedMeasure.measureType.code}.label`),
      })
    )
    return response.redirect().toRoute('tracked_measures.index', { id: vivarium.id })
  }

  /**
   * A tracked measure of the vivarium of the URL, with its type: 404 for
   * one of another vivarium.
   */
  private find(vivarium: Vivarium, id: string) {
    return TrackedMeasure.query()
      .where('vivarium_id', vivarium.id)
      .where('id', id)
      .preload('measureType')
      .firstOrFail()
  }
}
