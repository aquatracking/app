import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import Vivarium from '#models/vivarium'
import { redirectToRoutine } from '#helpers/routine_return'
import { errors as lucidErrors } from '@adonisjs/lucid'
import { readingValidator } from '#validators/reading'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { ReadingService, type Reading } from '#services/reading_service'
import { ActivityPage } from '#helpers/activity_page'
import {
  activityQs,
  redirectToActivity,
  redirectToCreated,
  requestedActivity,
} from '#helpers/activity_context'

/**
 * Readings of a vivarium (docs/features/06-measures.md), shown by the activity
 * page (docs/features/20-activity.md). A reading is created, edited and deleted
 * as a whole, identified by its instant in the URL: there is no route for one
 * measure. No change on an archived vivarium.
 */
@inject()
export default class MeasuresController {
  constructor(
    protected readingService: ReadingService,
    protected activityPage: ActivityPage
  ) {}

  /**
   * Saves the form of a new reading, then goes back to the dashboard, or to the
   * page it was opened from.
   */
  async storeReading({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const data = await request.validateUsing(readingValidator, {
      meta: await this.validationMeta(auth.getUserOrFail().timezone, vivarium),
    })

    const count = await this.readingService.create(vivarium, data)

    session.notify('success', i18n.t('measures.reading.created', { count }))
    /**
     * The reading as it is now, with the types of the one it joined.
     */
    const reading = await this.readingService.find(vivarium, data.measuredAt.startOf('minute'))
    const types = reading?.measures.map(({ measureType }) => measureType.code) ?? []
    if (
      redirectToCreated({ request, response }, vivarium, { types }) ||
      redirectToRoutine({ request, response }, vivarium)
    ) {
      return
    }
    return response.redirect().toRoute('vivariums.show', { id: vivarium.id })
  }

  /**
   * The activity page with the form of one of its readings open, in the
   * context it was opened from ("activity").
   */
  async editReading(ctx: HttpContext) {
    const { params, bouncer, request, inertia } = ctx
    const vivarium = await Vivarium.query()
      .where('id', params.id)
      .withScopes((scopes) => scopes.withSharing())
      .firstOrFail()
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const reading = await this.findReadingOrFail(vivarium, params.measuredAt)
    const context = requestedActivity(request)

    return inertia.render(
      'activity/index',
      await this.activityPage.props(ctx, vivarium, context ? activityQs(context) : {}, reading)
    )
  }

  /**
   * Saves the edited reading, then goes back to the activity, with the same
   * tab, filters and date.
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
    return redirectToActivity({ request, response }, vivarium)
  }

  async destroyReading({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const reading = await this.findReadingOrFail(vivarium, params.measuredAt)

    const count = await this.readingService.destroy(vivarium, reading)

    session.notify('success', i18n.t('measures.reading.deleted', { count }))
    return redirectToActivity({ request, response }, vivarium)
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
}
