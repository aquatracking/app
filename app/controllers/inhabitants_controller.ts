import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import { logQs } from '#helpers/log_qs'
import type Inhabitant from '#models/inhabitant'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { logFormProps } from '#helpers/log_form_props'
import { AgendaService } from '#services/agenda_service'
import { LogEntryService } from '#services/log_entry_service'
import { InhabitantService } from '#services/inhabitant_service'
import LogEntryTransformer from '#transformers/log_entry_transformer'
import VivariumTransformer from '#transformers/vivarium_transformer'
import InhabitantTransformer from '#transformers/inhabitant_transformer'
import SpeciesSuggestionTransformer from '#transformers/species_suggestion_transformer'
import { createInhabitantValidator, updateInhabitantValidator } from '#validators/inhabitant'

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
    protected logEntryService: LogEntryService,
    protected agendaService: AgendaService
  ) {}

  /**
   * The current inhabitants, then the former ones. The suggestions of
   * species are absent from the first render, loaded by a partial reload
   * when the "New inhabitant" window opens.
   */
  async index({ params, auth, bouncer, inertia, i18n }: HttpContext) {
    const vivarium = await this.findVivarium(params.id)
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const { current, former } = this.inhabitantService.sorted(
      await this.inhabitantService.list([vivarium.id]),
      i18n.locale
    )

    return inertia.render('inhabitants/index', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      inhabitants: InhabitantTransformer.transform(current),
      formerInhabitants: InhabitantTransformer.transform(former),
      speciesSuggestions: inertia.optional(async () =>
        SpeciesSuggestionTransformer.transform(
          await this.inhabitantService.speciesSuggestions(user)
        )
      ),
    })
  }

  /**
   * Creates an inhabitant with its first entry, then goes back to the
   * population.
   */
  async store({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const user = auth.getUserOrFail()
    const data = await request.validateUsing(createInhabitantValidator, {
      meta: { timezone: user.timezone, startedOn: vivarium.startedOn.toISODate()! },
    })

    await this.inhabitantService.create(vivarium, user, data)

    session.notify('success', i18n.t('population.notifications.created'))
    return response.redirect().withQs(false).toRoute('inhabitants.index', { id: vivarium.id })
  }

  /**
   * The page of an inhabitant: its card, its number and its entries, 50
   * per page, from the most recent. A page beyond the last one goes to
   * the last one. The window of a log entry opens on it.
   */
  async show({ params, auth, bouncer, request, response, session, inertia, i18n }: HttpContext) {
    const vivarium = await this.findVivarium(params.id)
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const inhabitant = await this.findInhabitantOrFail(vivarium, params.inhabitantId)
    const { page = 1 } = logQs(request.qs())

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
          { qs: logQs({ page: lastPage }) }
        )
    }
    for (const entry of entries) {
      entry.$setRelated('inhabitant', inhabitant)
    }

    const canDelete =
      (await bouncer.with(VivariumPolicy).allows('deleteInhabitant', vivarium)) &&
      (await this.inhabitantService.isDeletable(inhabitant))
    return inertia.render('inhabitants/show', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      inhabitant: InhabitantTransformer.transform(inhabitant),
      entries: LogEntryTransformer.transform(entries.all(), user, vivarium),
      pagination: { currentPage: page, lastPage },
      canDelete,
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
        { qs: logQs(request.qs()) }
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

  private findVivarium(id: string) {
    return Vivarium.query()
      .where('id', id)
      .withScopes((scopes) => scopes.withSharing())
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
