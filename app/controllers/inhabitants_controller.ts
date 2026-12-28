import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import { pageQs } from '#helpers/page_qs'
import type Inhabitant from '#models/inhabitant'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { WindowProps } from '#helpers/window_props'
import type PlannedEntry from '#models/planned_entry'
import type RecurringTask from '#models/recurring_task'
import { AgendaService, type Viewer, type VivariumRoutine } from '#services/agenda_service'
import AgendaItemTransformer from '#transformers/agenda_item_transformer'
import { InhabitantService } from '#services/inhabitant_service'
import LogEntryTransformer from '#transformers/log_entry_transformer'
import VivariumTransformer from '#transformers/vivarium_transformer'
import InhabitantTransformer from '#transformers/inhabitant_transformer'
import EvolutionPointTransformer from '#transformers/evolution_point_transformer'
import InhabitantSummaryTransformer from '#transformers/inhabitant_summary_transformer'
import SpeciesSuggestionTransformer from '#transformers/species_suggestion_transformer'
import vine from '@vinejs/vine'
import {
  createInhabitantValidator,
  planInhabitantValidator,
  updateInhabitantValidator,
} from '#validators/inhabitant'

/**
 * Population of a vivarium (docs/features/17-population.md): its
 * inhabitants and their number, computed from the log, and the page of
 * each with its entries. Its owner and its members create an inhabitant
 * and edit its card; only its owner deletes one. Read-only on an
 * archived vivarium.
 */
@inject()
export default class InhabitantsController {
  constructor(
    protected inhabitantService: InhabitantService,
    protected agendaService: AgendaService,
    protected windowProps: WindowProps
  ) {}

  /**
   * The current inhabitants, each with the last change and the curve of
   * its number, the planned ones, then the former ones, under what is
   * planned for the population. The suggestions of species are absent from the
   * first render, loaded by a partial reload when the "New inhabitant"
   * window opens.
   */
  async index({ params, auth, bouncer, inertia, i18n }: HttpContext) {
    const vivarium = await this.findVivarium(params.id)
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const { current, planned, former } = this.inhabitantService.sorted(
      await this.inhabitantService.list([vivarium.id]),
      i18n.locale
    )
    await this.inhabitantService.addHistories(current)

    return inertia.render('inhabitants/index', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      inhabitants: InhabitantTransformer.transform(current).useVariant('forRegister'),
      plannedInhabitants: InhabitantTransformer.transform(planned),
      formerInhabitants: InhabitantTransformer.transform(former),
      speciesSuggestions: inertia.optional(async () =>
        SpeciesSuggestionTransformer.transform(
          await this.inhabitantService.speciesSuggestions(user)
        )
      ),
      ...this.plannedProps(
        { auth, inertia, i18n },
        vivarium,
        ({ category }) => category === 'inhabitants'
      ),
    })
  }

  /**
   * Creates an inhabitant with its first entry, or, with "planned", with
   * its arrival or birth planned (docs/features/18-planned-inhabitants.md),
   * then goes back to the population.
   */
  async store({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const user = auth.getUserOrFail()
    const meta = { timezone: user.timezone, startedOn: vivarium.startedOn.toISODate()! }

    if (vine.helpers.isTrue(request.input('planned'))) {
      const data = await request.validateUsing(planInhabitantValidator, { meta })
      await this.inhabitantService.plan(vivarium, data)
      session.notify('success', i18n.t('routine.notifications.planned_created'))
    } else {
      const data = await request.validateUsing(createInhabitantValidator, { meta })
      await this.inhabitantService.create(vivarium, user, data)
      session.notify('success', i18n.t('population.notifications.created'))
    }

    return response.redirect().withQs(false).toRoute('inhabitants.index', { id: vivarium.id })
  }

  /**
   * The page of an inhabitant: its card, its number, the totals and the
   * curve of all its entries (docs/features/19-interface-redesign.md),
   * what is planned for it and its entries, 50 per page, from the most
   * recent. A page beyond the last one goes to the last one. The window
   * of a log entry opens on it.
   */
  async show({ params, auth, bouncer, request, response, session, inertia, i18n }: HttpContext) {
    const vivarium = await this.findVivarium(params.id)
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const inhabitant = await this.findInhabitantOrFail(vivarium, params.inhabitantId)
    const { page = 1 } = pageQs(request.qs())

    const entries = await this.inhabitantService.entries(inhabitant, page)
    const lastPage = Math.max(1, entries.lastPage)
    if (page > lastPage) {
      session.reflash()
      return response
        .redirect()
        .withQs(false)
        .toRoute(
          'inhabitants.show',
          { id: vivarium.id, inhabitantId: inhabitant.id },
          { qs: pageQs({ page: lastPage }) }
        )
    }
    for (const entry of entries) {
      entry.$setRelated('inhabitant', inhabitant)
    }
    await this.inhabitantService.addHistories([inhabitant])
    const { summary, evolution } = inhabitant.history

    const canDelete =
      (await bouncer.with(VivariumPolicy).allows('deleteInhabitant', vivarium)) &&
      (await this.inhabitantService.isDeletable(inhabitant))
    return inertia.render('inhabitants/show', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      inhabitant: InhabitantTransformer.transform(inhabitant),
      summary: summary && InhabitantSummaryTransformer.transform(summary),
      evolution: EvolutionPointTransformer.transform(evolution),
      entries: LogEntryTransformer.transform(entries.all(), user, vivarium),
      pagination: { currentPage: page, lastPage, total: entries.total },
      canDelete,
      ...this.plannedProps(
        { auth, inertia, i18n },
        vivarium,
        ({ inhabitantId }) => inhabitantId === inhabitant.id
      ),
    })
  }

  /**
   * Saves the edited card, then goes back to the page of the inhabitant.
   */
  async update({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const inhabitant = await this.findInhabitantOrFail(vivarium, params.inhabitantId)
    const data = await request.validateUsing(updateInhabitantValidator)

    await this.inhabitantService.update(vivarium, inhabitant, data)

    session.notify('success', i18n.t('population.notifications.updated'))
    return response
      .redirect()
      .withQs(false)
      .toRoute(
        'inhabitants.show',
        { id: vivarium.id, inhabitantId: inhabitant.id },
        { qs: pageQs(request.qs()) }
      )
  }

  /**
   * Deletes an inhabitant that nothing designates, then goes back to the
   * population. The owner only.
   */
  async destroy({ params, bouncer, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('deleteInhabitant', vivarium)
    const inhabitant = await this.findInhabitantOrFail(vivarium, params.inhabitantId)

    await this.inhabitantService.destroy(vivarium, inhabitant)

    session.notify('success', i18n.t('population.notifications.deleted'))
    return response.redirect().withQs(false).toRoute('inhabitants.index', { id: vivarium.id })
  }

  /**
   * The "Planned" section of a page of the population and what its
   * windows need (docs/features/17-population.md, "Prévu d'un
   * habitant"): the recurring tasks in progress and the planned entries
   * that "keep" retains, whatever their number.
   */
  private plannedProps(
    ctx: Pick<HttpContext, 'auth' | 'inertia' | 'i18n'>,
    vivarium: Vivarium,
    keep: (template: RecurringTask | PlannedEntry) => boolean
  ) {
    const { i18n } = ctx
    const user = ctx.auth.getUserOrFail()
    const viewer: Viewer = { timezone: user.timezone, now: DateTime.now(), i18n }
    let loaded: Promise<VivariumRoutine> | undefined
    const routine = () =>
      (loaded ??= this.agendaService
        .routines([vivarium], viewer, { overviews: new Map() })
        .then(([own]) => own))

    return {
      planned: async () =>
        AgendaItemTransformer.transform(
          this.agendaService.plannedFor(await routine(), viewer, keep),
          user,
          i18n,
          vivarium.isArchived
        ),
      today: this.agendaService.today(viewer),
      ...this.windowProps.props(ctx, vivarium, routine),
    }
  }

  private findVivarium(id: string) {
    return Vivarium.query()
      .where('id', id)
      .withScopes((scopes) => scopes.withSharing())
      .preload('cover')
      .firstOrFail()
  }

  /**
   * The inhabitant of the vivarium of the URL, or a 404: also for the
   * inhabitant of another vivarium.
   */
  private async findInhabitantOrFail(vivarium: Vivarium, id: string): Promise<Inhabitant> {
    const inhabitant = await this.inhabitantService.find(vivarium, id)
    if (!inhabitant) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }
    return inhabitant
  }
}
