import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { ReadingService } from '#services/reading_service'
import VivariumTransformer from '#transformers/vivarium_transformer'
import MeasureTypeTransformer from '#transformers/measure_type_transformer'
import MeasureSeriesTransformer from '#transformers/measure_series_transformer'
import { CHART_RANGES, MeasureSeriesService } from '#services/measure_series_service'
import MeasureTypeDefinitionTransformer from '#transformers/measure_type_definition_transformer'
import { LogEntryService } from '#services/log_entry_service'
import { InhabitantService } from '#services/inhabitant_service'
import { AgendaService } from '#services/agenda_service'
import { logFormProps } from '#helpers/log_form_props'

/**
 * Chart of a measure type of a vivarium (docs/features/07-charts.md),
 * tracked or measured only. Read-only: also on an archived vivarium. It
 * also opens the "Add" window of the dashboard (docs/features/13-log.md).
 */
@inject()
export default class ChartsController {
  constructor(
    protected measureSeriesService: MeasureSeriesService,
    protected readingService: ReadingService,
    protected logEntryService: LogEntryService,
    protected agendaService: AgendaService,
    protected inhabitantService: InhabitantService
  ) {}

  async show({ params, auth, bouncer, request, inertia, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const now = DateTime.now()
    const types = await this.measureSeriesService.chartTypes(vivarium, params.code)
    if (!types) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }
    const range = MeasureSeriesService.parseRange(request.qs().range)

    return inertia.render('charts/show', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      measureType: MeasureTypeTransformer.transform(types.measureType).useVariant('withDecimals'),
      trackedTypes: MeasureTypeTransformer.transform(types.tracked),
      ranges: [...CHART_RANGES],
      /**
       * Evaluated on demand: a partial reload of the suggestions of the
       * log does not compute the series again (docs/features/13-log.md),
       * nor a live update of the series the "Add" window
       * (docs/features/16-live-updates.md).
       */
      series: async () =>
        MeasureSeriesTransformer.transform(
          await this.measureSeriesService.series(vivarium, types.measureType, range, {
            timezone: user.timezone,
            now,
            targetRange: types.trackedMeasure?.targetRange ?? null,
            schedule: types.trackedMeasure?.schedule ?? null,
          })
        ),
      readingFields: async () =>
        MeasureTypeDefinitionTransformer.transform(
          vivarium.isArchived ? [] : await this.readingService.fieldTypes(vivarium)
        ),
      ...logFormProps(
        { inertia, i18n },
        {
          log: this.logEntryService,
          agenda: this.agendaService,
          inhabitants: this.inhabitantService,
        },
        user,
        vivarium
      ),
    })
  }
}
