import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import { WindowProps } from '#helpers/window_props'
import { AgendaService, type Viewer } from '#services/agenda_service'
import { agendaSlices, agendaSliceProps } from '#helpers/agenda_props'
import VivariumTransformer from '#transformers/vivarium_transformer'
import AgendaItemTransformer from '#transformers/agenda_item_transformer'

/**
 * The global agenda (docs/features/15-routine.md): what is due, then the
 * days of the agenda, of all the vivariums in service the user owns or
 * is a member of, in a constant number of queries whatever their number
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
      .orderBy('name', 'asc')

    /**
     * Read once, and only when a prop needs it: not by the partial reload
     * of a slice.
     */
    let loaded: ReturnType<AgendaService['routines']> | undefined
    const routines = () => (loaded ??= this.agendaService.routines(vivariums, viewer))

    /**
     * The vivarium of the line whose window is open ("?vivarium="), one of
     * those of the page.
     */
    const written = vivariums.find(({ id }) => id === request.qs().vivarium)

    return inertia.render('agenda/index', {
      vivariums: VivariumTransformer.transform(vivariums, user).useVariant('forViewer'),
      today: this.agendaService.today(viewer),
      agendaEmpty: async () => this.agendaService.isEmpty(await routines(), viewer),
      agendaDue: async () =>
        AgendaItemTransformer.transform(
          this.agendaService.due(await routines(), viewer),
          user,
          i18n
        ),
      ...(await agendaSliceProps(
        { inertia, request },
        this.agendaService,
        vivariums,
        user,
        viewer,
        agendaSlices({ request })
      )),
      ...this.windowProps.props({ auth, inertia, i18n }, written),
    })
  }
}
