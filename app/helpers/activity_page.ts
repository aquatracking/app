import { DateTime } from 'luxon'
import Device from '#models/device'
import MeasureType from '#models/measure_type'
import { inject } from '@adonisjs/core'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import {
  ACTIVITY_TABS,
  activityContext,
  activityOnTab,
  activityQs,
  encodeActivity,
  isDay,
} from '#helpers/activity_context'
import { periodCount } from '#helpers/period_count'
import { localDayStart } from '#helpers/local_days'
import { logFormProps } from '#helpers/log_form_props'
import { AgendaService } from '#services/agenda_service'
import { ActivityService } from '#services/activity_service'
import { LogEntryService } from '#services/log_entry_service'
import { InhabitantService } from '#services/inhabitant_service'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { DeviceMeasureService } from '#services/device_measure_service'
import { MeasureSeriesService } from '#services/measure_series_service'
import { ReadingService, type Reading } from '#services/reading_service'
import ReadingTransformer from '#transformers/reading_transformer'
import VivariumTransformer from '#transformers/vivarium_transformer'
import DeviceDayTransformer from '#transformers/device_day_transformer'
import ActivityDayTransformer from '#transformers/activity_day_transformer'
import MeasureTypeTransformer from '#transformers/measure_type_transformer'
import DeviceMeasureTransformer from '#transformers/device_measure_transformer'
import MeasureTypeDefinitionTransformer from '#transformers/measure_type_definition_transformer'

/**
 * Props of the activity page (docs/features/20-activity.md), rendered by
 * itself and behind the form of an edited reading.
 */
@inject()
export class ActivityPage {
  constructor(
    protected activityService: ActivityService,
    protected readingService: ReadingService,
    protected trackedMeasureService: TrackedMeasureService,
    protected deviceMeasureService: DeviceMeasureService,
    protected measureSeriesService: MeasureSeriesService,
    protected logEntryService: LogEntryService,
    protected agendaService: AgendaService,
    protected inhabitantService: InhabitantService
  ) {}

  /**
   * @param vivarium With its number of members (scope "withSharing").
   * @param qs Tab, filters and date (activityContext).
   * @param edited The reading whose form is open.
   */
  async props(
    ctx: Pick<HttpContext, 'inertia' | 'i18n' | 'request' | 'auth'>,
    vivarium: Vivarium,
    qs: Record<string, unknown>,
    edited: Reading | null = null
  ) {
    const { inertia, i18n } = ctx
    const user = ctx.auth.getUserOrFail()
    const devices = await Device.query()
      .where('vivarium_id', vivarium.id)
      .orderByRaw('lower(name)')
      .orderBy('id')
    const context = activityContext(qs, { hasDevices: devices.length > 0 })
    const { tab, type, category, device, date } = context
    const onDevices = tab === 'devices'

    /**
     * Read once for the props that need them, and not by a partial reload
     * of the others.
     */
    const measuredTypes = once(async () =>
      tab === 'log'
        ? []
        : await this.readingService.measuredTypes(
            vivarium,
            onDevices ? (devices.find(({ id }) => id === device)?.id ?? 'device') : 'manual'
          )
    )
    const page = once(async () =>
      this.activityService.page(
        vivarium,
        context,
        { types: await measuredTypes(), devices },
        user.timezone
      )
    )
    const targetRanges = once(() => this.trackedMeasureService.targetRanges(vivarium))
    const detail = once(() => this.requestedDay(ctx, devices, user))

    return {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      tab,
      /**
       * The tabs of the page, each with the query string that opens it.
       */
      tabs: ACTIVITY_TABS.filter((other) => other !== 'devices' || devices.length > 0).map(
        (other) => ({ tab: other, qs: activityQs(activityOnTab(context, other)) })
      ),
      /**
       * As in the URL: a value that is none of the choices lists nothing.
       */
      filters: { type, category, device },
      date,
      today: DateTime.now().setZone(user.timezone).toISODate()!,
      /**
       * The choices of the filters of the tab, null for a filter that is
       * not to show. Those of the categories are "logCategories".
       */
      types: async () => {
        const types = await measuredTypes()
        return tab === 'log' || (onDevices && types.length < 2 && type === null)
          ? null
          : MeasureTypeTransformer.transform(types)
      },
      devices:
        onDevices && (devices.length >= 2 || device !== null)
          ? devices.map(({ id, name }) => ({ id, name }))
          : null,
      days: async () => {
        const { days } = await page()
        return ActivityDayTransformer.transform(days, user, vivarium, await targetRanges())
      },
      /**
       * The query strings of the pages of the older and of the more recent
       * days, null without any.
       */
      older: async () => {
        const { older } = await page()
        return older === null ? null : activityQs({ ...context, date: older })
      },
      newer: async () => {
        const { newer } = await page()
        return newer && activityQs({ ...context, date: newer.date })
      },
      /**
       * To send back as "activity" with each change made from the page.
       */
      activity: encodeActivity(context),
      deviceDay: inertia.optional(async () => {
        const day = await detail()
        const unfolded = day && (await this.activityService.deviceDay(vivarium, day))
        return (
          unfolded &&
          DeviceDayTransformer.transform(
            unfolded,
            user.timezone,
            await targetRanges(),
            this.measureSeriesService.shortestRangeFrom(
              localDayStart(unfolded.date, user.timezone),
              user.timezone,
              DateTime.now()
            )
          )
        )
      }),
      deviceHour: inertia.optional(async () => {
        const day = await detail()
        const startsAt = DateTime.fromISO(String(ctx.request.qs().detailHour))
        return day && startsAt.setZone(user.timezone).toISODate() === day.date
          ? DeviceMeasureTransformer.transform(
              await this.activityService.deviceHour(vivarium, day, startsAt),
              await targetRanges()
            )
          : null
      }),
      periodCount: inertia.optional(() => periodCount(ctx, this.deviceMeasureService, vivarium)),
      editedReading:
        edited && ReadingTransformer.transform(edited, user.timezone).useVariant('forEdit'),
      editedFields: MeasureTypeDefinitionTransformer.transform(
        edited ? await this.readingService.fieldTypes(vivarium, edited) : []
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
    }
  }

  /**
   * The day of a sensor to unfold, by "detailDate", "detailDevice" and
   * "detailType": names that are no filter of the page. Null when it is
   * not one of the vivarium.
   */
  private async requestedDay(
    { request }: Pick<HttpContext, 'request'>,
    devices: Device[],
    { timezone }: User
  ) {
    const { detailDate, detailDevice, detailType } = request.qs()
    const device = devices.find(({ id }) => id === detailDevice)
    if (
      !device ||
      typeof detailDate !== 'string' ||
      typeof detailType !== 'string' ||
      !isDay(detailDate)
    ) {
      return null
    }
    const measureType = await MeasureType.findBy('code', detailType)
    return measureType ? { date: detailDate, device, measureType, timezone } : null
  }
}

function once<T>(read: () => Promise<T>) {
  let value: Promise<T> | undefined
  return () => (value ??= read())
}
