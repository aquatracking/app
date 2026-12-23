import type { DateTime } from 'luxon'
import { iso } from '#helpers/instants'
import { localDayBounds } from '#helpers/local_days'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { ChartRange } from '#services/measure_series_service'
import DeviceMeasureTransformer from '#transformers/device_measure_transformer'
import type { DeviceAggregate, DeviceDayDetail } from '#services/activity_service'
import {
  NO_TARGET_RANGE,
  targetStatus,
  type TargetRange,
  type TargetStatus,
} from '#models/tracked_measure'

/**
 * From the best to the worst.
 */
const STATUSES: TargetStatus[] = ['on_target', 'watch', 'alert']

/**
 * The status of a group of measures of a sensor
 * (docs/features/20-activity.md): the worst of its minimum and of its
 * maximum, with the bound that has it, "both" when they share it. No
 * bound when nothing is to tell, or when both are the same value.
 */
export function aggregateStatus({ min, max }: DeviceAggregate, range?: TargetRange) {
  const [ofMin, ofMax] = [min, max].map((value) => targetStatus(range ?? NO_TARGET_RANGE, value))
  const rank = (status: TargetStatus | null) => (status ? STATUSES.indexOf(status) : -1)
  const status = rank(ofMin) >= rank(ofMax) ? ofMin : ofMax
  const marked = min !== max && (status === 'watch' || status === 'alert')
  return {
    status,
    bound: marked
      ? ofMin === ofMax
        ? ('both' as const)
        : status === ofMin
          ? ('min' as const)
          : ('max' as const)
      : null,
  }
}

/**
 * The offset of an hour repeated by the change to winter time, "UTC+2",
 * which tells it from the other one. Null for any other hour.
 */
function repeatedHourOffset(startsAt: DateTime, timezone: string) {
  const local = startsAt.setZone(timezone)
  const repeated = [-1, 1].some((hours) => {
    const other = local.plus({ hours })
    return other.hour === local.hour && other.offset !== local.offset
  })
  return repeated ? `UTC${local.toFormat('Z')}` : null
}

/**
 * A day of a sensor, unfolded on the activity page
 * (docs/features/20-activity.md): its measures, or its hours, each
 * identified by its first instant in UTC, null for the other form.
 * "chartRange" is the range of its chart that contains the whole day, and
 * "period" its first and last minutes, as "datetime-local" fields expect
 * them, to delete a period.
 */
export default class DeviceDayTransformer extends BaseTransformer<DeviceDayDetail> {
  constructor(
    resource: DeviceDayDetail,
    protected timezone: string,
    protected targetRanges: Map<string, TargetRange>,
    protected chartRange: ChartRange
  ) {
    super(resource)
  }

  toObject() {
    const { date, device, measureType, count, measures, hours } = this.resource
    const { from, to } = localDayBounds(date, this.timezone)
    const local = (instant: DateTime) =>
      instant.setZone(this.timezone).toFormat("yyyy-MM-dd'T'HH:mm")
    return {
      date,
      device: this.pick(device, ['id', 'name']),
      measureType: this.pick(measureType, ['code', 'unit', 'decimals']),
      count,
      measures: measures && DeviceMeasureTransformer.transform(measures, this.targetRanges),
      hours:
        hours &&
        hours.map((hour) => ({
          startsAt: iso(hour.startsAt),
          offset: repeatedHourOffset(hour.startsAt, this.timezone),
          count: hour.count,
          min: hour.min,
          max: hour.max,
          ...aggregateStatus(hour, this.targetRanges.get(measureType.id)),
        })),
      chartRange: this.chartRange,
      period: { from: local(from), to: local(to.minus({ minutes: 1 })) },
    }
  }
}
