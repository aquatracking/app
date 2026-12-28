import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import { WindowProps } from '#helpers/window_props'
import { AgendaService, type Viewer } from '#services/agenda_service'
import AgendaDayTransformer from '#transformers/agenda_day_transformer'
import AgendaItemTransformer from '#transformers/agenda_item_transformer'

/**
 * The global agenda (docs/features/15-routine.md): that of the "To do"
 * page, of all the vivariums in service the user owns or is a member of,
 * in a constant number of queries whatever their number
 * (docs/data-model.md). The lines act on their vivarium, with the windows
 * of its "To do" page, whose data they load.
 */
@inject()
export default class AgendaController {
  constructor(
    protected agendaService: AgendaService,
    protected windowProps: WindowProps
  ) {}

  async index({ auth, request, inertia, i18n }: HttpContext) {
    const user = auth.getUserOrFail()
    const viewer: Viewer = { timezone: user.timezone, now: DateTime.now(), i18n }
    const vivariums = await Vivarium.query()
      .withScopes((scopes) => scopes.accessibleBy(user))
      .withScopes((scopes) => scopes.active())
      .preload('cover')
      .orderBy('name', 'asc')

    /**
     * Read once, and only when a prop needs it.
     */
    let loaded: ReturnType<AgendaService['routines']> | undefined
    const routines = () => (loaded ??= this.agendaService.routines(vivariums, viewer))

    /**
     * The vivarium of the line whose window is open ("?vivarium="), one of
     * those of the page.
     */
    const written = vivariums.find(({ id }) => id === request.qs().vivarium)

    return inertia.render('agenda/index', {
      today: this.agendaService.today(viewer),
      agendaDue: async () =>
        AgendaItemTransformer.transform(
          this.agendaService.due(await routines(), viewer),
          user,
          i18n
        ),
      agendaWeek: async () =>
        AgendaDayTransformer.transform(
          this.agendaService.week(await routines(), viewer),
          user,
          i18n
        ),
      agendaLater: async () =>
        AgendaDayTransformer.transform(
          this.agendaService.later(await routines(), viewer),
          user,
          i18n
        ),
      agendaUndated: async () =>
        AgendaItemTransformer.transform(this.agendaService.undated(await routines()), user, i18n),
      agendaEmpty: async () => this.agendaService.isEmpty(await routines(), viewer),
      ...this.windowProps.props({ auth, inertia, i18n }, written),
    })
  }
}
