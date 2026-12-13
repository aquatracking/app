import { DateTime } from 'luxon'
import Vivarium, { CLIMATES, VIVARIUM_KINDS, WATER_TYPES } from '#models/vivarium'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { VivariumService } from '#services/vivarium_service'
import { ReadingService } from '#services/reading_service'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { LogEntryService } from '#services/log_entry_service'
import { InhabitantService } from '#services/inhabitant_service'
import { AgendaService } from '#services/agenda_service'
import { logFormProps } from '#helpers/log_form_props'
import TileTransformer from '#transformers/tile_transformer'
import { MeasureSeriesService } from '#services/measure_series_service'
import VivariumTransformer from '#transformers/vivarium_transformer'
import VivariumKindTransformer from '#transformers/vivarium_kind_transformer'
import type User from '#models/user'
import MeasureTypeDefinitionTransformer from '#transformers/measure_type_definition_transformer'
import { createVivariumValidator, updateVivariumValidator } from '#validators/vivarium'

/**
 * The vivariums of the signed-in user, own and shared with them
 * (docs/features/04-vivariums.md, docs/features/11-sharing.md).
 * There is no deletion: archiving is the only way to remove a vivarium
 * from the home page.
 */
@inject()
export default class VivariumsController {
  constructor(
    protected readingService: ReadingService,
    protected vivariumService: VivariumService,
    protected trackedMeasureService: TrackedMeasureService,
    protected logEntryService: LogEntryService,
    protected agendaService: AgendaService,
    protected inhabitantService: InhabitantService
  ) {}

  /**
   * Home page: the vivariums in service the user owns or is a member of,
   * by name, each with the number of its tracked measures out of limits
   * and to watch (docs/features/10-target-ranges.md,
   * docs/features/11-sharing.md), stale and to measure, and its tasks
   * and planned entries due, and above them the "To do" list of those
   * that have some (docs/features/14-measure-schedule.md,
   * docs/features/15-routine.md). The levels and the due dates of the
   * list and of the cards are computed at the same instant, in a
   * constant number of queries.
   */
  async index({ auth, inertia, i18n }: HttpContext) {
    const user = auth.getUserOrFail()
    const viewer = { timezone: user.timezone, now: DateTime.now(), i18n }
    const vivariums = await this.forCards(user).withScopes((scopes) => scopes.active())
    const overviews = await this.trackedMeasureService.overviews(vivariums, viewer.now)
    const routines = await this.agendaService.overviews(vivariums, viewer, overviews)
    for (const vivarium of vivariums) {
      vivarium.$extras.measureOverview = overviews.get(vivarium.id)
      vivarium.$extras.routineOverview = routines.get(vivarium.id)
    }
    return inertia.render('vivariums/index', {
      vivariums: VivariumTransformer.transform(vivariums, user).useVariant('forCard'),
      todo: VivariumTransformer.transform(
        this.agendaService.todo(vivariums, overviews, routines),
        user
      ).useVariant('forTodo'),
      hasArchived: async () => {
        const archived = await Vivarium.query()
          .withScopes((scopes) => scopes.accessibleBy(user))
          .withScopes((scopes) => scopes.archived())
          .first()
        return archived !== null
      },
    })
  }

  async archived({ auth, inertia }: HttpContext) {
    const user = auth.getUserOrFail()
    const vivariums = await this.forCards(user).withScopes((scopes) => scopes.archived())

    return inertia.render('vivariums/archived', {
      vivariums: VivariumTransformer.transform(vivariums, user).useVariant('forCard'),
    })
  }

  async create({ auth, inertia }: HttpContext) {
    return inertia.render('vivariums/create', {
      today: DateTime.now().setZone(auth.getUserOrFail().timezone).toISODate()!,
      kinds: VivariumKindTransformer.transform([...VIVARIUM_KINDS]),
      waterTypes: [...WATER_TYPES],
      climates: [...CLIMATES],
    })
  }

  async store({ auth, request, response, session, i18n }: HttpContext) {
    const user = auth.getUserOrFail()
    const data = await request.validateUsing(createVivariumValidator, {
      meta: { timezone: user.timezone },
    })

    const vivarium = await this.vivariumService.create(user, data)

    session.notify('success', i18n.t('vivariums.created', { name: vivarium.name }))
    return response.redirect().toRoute('vivariums.show', { id: vivarium.id })
  }

  /**
   * Dashboard of the vivarium: its header, one tile per tracked measure
   * and the "Add" window: the reading form, whose fields are the tracked
   * measures (none when archived), and the form of a log entry
   * (docs/features/13-log.md). The tiles and the window are evaluated on
   * demand: a partial reload of the suggestions of the log does not
   * compute the tiles again, nor a live update of the tiles the window
   * (docs/features/16-live-updates.md).
   */
  @inject()
  async show(
    { params, auth, bouncer, inertia, i18n }: HttpContext,
    measureSeriesService: MeasureSeriesService
  ) {
    const vivarium = await Vivarium.query()
      .where('id', params.id)
      .withScopes((scopes) => scopes.withSharing())
      .firstOrFail()
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const now = DateTime.now()

    return inertia.render('vivariums/show', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forDashboard'),
      tiles: async () =>
        TileTransformer.transform(
          await measureSeriesService.tiles(vivarium, { timezone: user.timezone, now })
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

  async edit({ params, auth, bouncer, inertia }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)
    const user = auth.getUserOrFail()

    return inertia.render('vivariums/edit', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      today: DateTime.now().setZone(user.timezone).toISODate()!,
      kinds: VivariumKindTransformer.transform([...VIVARIUM_KINDS]),
      waterTypes: [...WATER_TYPES],
      climates: [...CLIMATES],
    })
  }

  /**
   * Saves the form. The kind is not part of it: it cannot change.
   */
  async update({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)
    const { timezone } = auth.getUserOrFail()
    const firstRecorded = await this.vivariumService.firstMeasureOrLogEntryIn(vivarium, timezone)
    const data = await request.validateUsing(updateVivariumValidator, {
      meta: {
        timezone,
        kind: vivarium.kind,
        startedOn: vivarium.startedOn.toISODate()!,
        firstRecorded: firstRecorded && {
          date: firstRecorded.toISODate()!,
          label: firstRecorded.setLocale(i18n.locale).toLocaleString(DateTime.DATE_MED),
        },
      },
    })

    await this.vivariumService.update(vivarium, data)

    session.notify('success', i18n.t('vivariums.saved', { name: vivarium.name }))
    return response.redirect().toRoute('vivariums.edit', { id: vivarium.id })
  }

  async archive({ params, bouncer, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)

    await this.vivariumService.archive(vivarium)

    session.notify('success', i18n.t('vivariums.archived_notice', { name: vivarium.name }))
    return response.redirect().toRoute('vivariums.show', { id: vivarium.id })
  }

  async unarchive({ params, bouncer, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('unarchive', vivarium)

    await this.vivariumService.unarchive(vivarium)

    session.notify('success', i18n.t('vivariums.unarchived_notice', { name: vivarium.name }))
    return response.redirect().toRoute('vivariums.show', { id: vivarium.id })
  }

  /**
   * The vivariums the user owns or is a member of, by name, with their
   * sharing and the instant of their last reading ("lastMeasuredAt"), in
   * the same query.
   */
  private forCards(user: User) {
    return Vivarium.query()
      .withScopes((scopes) => scopes.accessibleBy(user))
      .withScopes((scopes) => scopes.withSharing())
      .withScopes((scopes) => scopes.withLastReading())
      .orderBy('name', 'asc')
  }
}
