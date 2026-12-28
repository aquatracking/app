import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import { ActivityPage } from '#helpers/activity_page'
import VivariumPolicy from '#policies/vivarium_policy'

/**
 * Activity of a vivarium (docs/features/20-activity.md): its readings,
 * its log and the measures of its sensors, by local day. Read only: also
 * on an archived vivarium. The changes are those of the readings, the log
 * entries and the measures of the sensors.
 */
@inject()
export default class ActivityController {
  constructor(protected activityPage: ActivityPage) {}

  async index(ctx: HttpContext) {
    const { params, bouncer, request, inertia } = ctx
    const vivarium = await Vivarium.query()
      .where('id', params.id)
      .withScopes((scopes) => scopes.withSharing())
      .preload('cover')
      .firstOrFail()
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)

    return inertia.render(
      'activity/index',
      await this.activityPage.props(ctx, vivarium, request.qs())
    )
  }

  /**
   * The former address of the readings.
   */
  async readings(ctx: HttpContext) {
    return this.toTab(ctx, 'readings')
  }

  /**
   * The former address of the log.
   */
  async log(ctx: HttpContext) {
    return this.toTab(ctx, 'log')
  }

  /**
   * To a tab, without the filters of the former address, once the access
   * is checked: a vivarium of someone else is not found there either.
   */
  private async toTab({ params, bouncer, response }: HttpContext, tab: 'readings' | 'log') {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    return response
      .redirect()
      .withQs(false)
      .toRoute('activity.index', { id: vivarium.id }, { qs: { tab } })
  }
}
