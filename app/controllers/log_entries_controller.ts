import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import { logQs } from '#helpers/log_qs'
import { redirectToRoutine } from '#helpers/routine_return'
import { errors as lucidErrors } from '@adonisjs/lucid'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { logFormProps } from '#helpers/log_form_props'
import { logEntryValidator } from '#validators/log_entry'
import { logCategoriesFor } from '#catalog/log_categories'
import { LogEntryService } from '#services/log_entry_service'
import { InhabitantService } from '#services/inhabitant_service'
import { AgendaService } from '#services/agenda_service'
import LogEntryTransformer from '#transformers/log_entry_transformer'
import VivariumTransformer from '#transformers/vivarium_transformer'
import type LogEntry from '#models/log_entry'
import { UUID } from '#mcp/tool'

/**
 * Log of a vivarium (docs/features/13-log.md): its entries by local day,
 * created, edited and deleted by its owner and its members. No change on
 * an archived vivarium.
 */
@inject()
export default class LogEntriesController {
  constructor(
    protected logEntryService: LogEntryService,
    protected agendaService: AgendaService,
    protected inhabitantService: InhabitantService
  ) {}

  /**
   * A page of the log, 20 days with an entry, optionally filtered by
   * category ("?category="). A page beyond the last one goes to the last
   * one, with the same filter.
   */
  async index({ params, auth, bouncer, request, response, session, inertia, i18n }: HttpContext) {
    const vivarium = await Vivarium.query()
      .where('id', params.id)
      .withScopes((scopes) => scopes.withSharing())
      .firstOrFail()
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const { category = null, page = 1 } = logQs(request.qs())

    const log = await this.logEntryService.list(vivarium, {
      timezone: user.timezone,
      page,
      category,
    })
    if (page > log.lastPage) {
      /**
       * The notification of the deletion that emptied the page goes on to
       * the last page.
       */
      session.reflash()
      return response
        .redirect()
        .withQs(false)
        .toRoute(
          'log_entries.index',
          { id: vivarium.id },
          { qs: logQs({ category, page: log.lastPage }) }
        )
    }

    return inertia.render('log_entries/index', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      entries: LogEntryTransformer.transform(log.entries, user, vivarium),
      pagination: { currentPage: log.currentPage, lastPage: log.lastPage },
      /**
       * The category of the filter when it applies to the vivarium, and
       * whether the URL asked for one: an unknown one lists nothing, with
       * "all categories" as the choice of the filter.
       */
      category: logCategoriesFor(vivarium.kind).some(({ code }) => code === category)
        ? category
        : null,
      filtered: category !== null,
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
   * Saves a new entry, then goes back to the dashboard, or to the first
   * page of the log when it was created from there ("from=log"), with its
   * filter if the entry is of that category, or to the "To do" page or
   * the global agenda ("from=todo", "from=agenda",
   * docs/features/15-routine.md), or to the page of an inhabitant
   * ("from=inhabitant", docs/features/17-population.md).
   */
  async store({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const user = auth.getUserOrFail()
    const data = await request.validateUsing(logEntryValidator, {
      meta: this.validationMeta(user.timezone, vivarium),
    })

    await this.logEntryService.create(vivarium, user, data)

    session.notify('success', i18n.t('log.entry.created'))
    if (
      redirectToRoutine({ request, response }, vivarium) ||
      this.redirectToInhabitant({ request, response }, vivarium, {})
    ) {
      return
    }
    if (request.input('from') !== 'log') {
      return response.redirect().withQs(false).toRoute('vivariums.show', { id: vivarium.id })
    }
    const { category } = logQs(request.qs())
    return response
      .redirect()
      .withQs(false)
      .toRoute(
        'log_entries.index',
        { id: vivarium.id },
        { qs: category === data.category ? { category } : {} }
      )
  }

  /**
   * Saves the edited entry, then goes back to the log, with the same
   * filter and page, or to the same page of the inhabitant it was edited
   * from ("from=inhabitant").
   */
  async update({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const entry = await this.findEntryOrFail(vivarium, params.entryId)
    const data = await request.validateUsing(logEntryValidator, {
      meta: this.validationMeta(auth.getUserOrFail().timezone, vivarium, entry),
    })

    /**
     * The form always sends the "Completes" field: "None" removes the
     * link (docs/features/15-routine.md).
     */
    await this.logEntryService.update(vivarium, entry, {
      ...data,
      recurringTaskId: data.recurringTaskId ?? null,
    })

    session.notify('success', i18n.t('log.entry.updated'))
    if (this.redirectToInhabitant({ request, response }, vivarium, logQs(request.qs()))) {
      return
    }
    return response
      .redirect()
      .withQs(false)
      .toRoute('log_entries.index', { id: vivarium.id }, { qs: logQs(request.qs()) })
  }

  /**
   * Deletes the entry, then goes back to the log, with the same filter
   * and page, or to the page of the inhabitant it was deleted from
   * ("from=inhabitant"): the last page when that one no longer exists.
   */
  async destroy({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const entry = await this.findEntryOrFail(vivarium, params.entryId)

    await this.logEntryService.destroy(vivarium, entry)

    session.notify('success', i18n.t('log.entry.deleted'))
    if (this.redirectToInhabitant({ request, response }, vivarium, logQs(request.qs()))) {
      return
    }
    return response
      .redirect()
      .withQs(false)
      .toRoute('log_entries.index', { id: vivarium.id }, { qs: logQs(request.qs()) })
  }

  /**
   * The entry of the vivarium of the URL, or a 404: also for the entry
   * of another vivarium.
   */
  private async findEntryOrFail(vivarium: Vivarium, id: string) {
    const entry = await this.logEntryService.find(vivarium, id)
    if (!entry) {
      throw new lucidErrors.E_ROW_NOT_FOUND()
    }
    return entry
  }

  /**
   * Redirects to the page of the inhabitant a form was opened from
   * ("from=inhabitant", its id as "inhabitant"), on the given page of its
   * entries: a page past the last one goes on to the last one. "from"
   * only takes this value, and "inhabitant" an id, never a URL. False
   * otherwise.
   */
  private redirectToInhabitant(
    { request, response }: Pick<HttpContext, 'request' | 'response'>,
    vivarium: Vivarium,
    qs: { page?: number }
  ) {
    const inhabitantId = request.input('inhabitant')
    if (
      request.input('from') !== 'inhabitant' ||
      typeof inhabitantId !== 'string' ||
      !UUID.test(inhabitantId)
    ) {
      return false
    }
    response
      .redirect()
      .withQs(false)
      .toRoute(
        'inhabitants.show',
        { id: vivarium.id, inhabitantId },
        { qs: qs.page ? { page: qs.page } : {} }
      )
    return true
  }

  private validationMeta(timezone: string, vivarium: Vivarium, entry?: LogEntry) {
    return {
      timezone,
      kind: vivarium.kind,
      startedOn: vivarium.startedOn.toISODate()!,
      editedOccurredAt: entry?.occurredAt ?? null,
      editedEntry: entry && { category: entry.category, inhabitantId: entry.inhabitantId },
    }
  }
}
