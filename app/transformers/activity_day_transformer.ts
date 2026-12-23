import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { TargetRange } from '#models/tracked_measure'
import type { ActivityDay } from '#services/activity_service'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { aggregateStatus } from '#transformers/device_day_transformer'
import LogEntryTransformer from '#transformers/log_entry_transformer'
import ReadingTransformer from '#transformers/reading_transformer'

/**
 * A local day of the activity page, "YYYY-MM-DD", with its items in their
 * order (docs/features/20-activity.md): the readings and the log entries,
 * or the days of the sensors, told apart by "kind".
 */
export default class ActivityDayTransformer extends BaseTransformer<ActivityDay> {
  /**
   * @param viewer The signed-in user (LogEntryTransformer).
   * @param vivarium With its number of members (LogEntryTransformer).
   * @param targetRanges Current target range of each tracked type, by
   * measure type id, for the status of the values.
   */
  constructor(
    resource: ActivityDay,
    protected viewer: User,
    protected vivarium: Vivarium,
    protected targetRanges: Map<string, TargetRange>
  ) {
    super(resource)
  }

  toObject() {
    return {
      date: this.resource.date,
      items: this.resource.items.map((item) => {
        if (item.kind === 'reading') {
          const { kind, reading } = item
          return {
            kind,
            ...new ReadingTransformer(reading, this.viewer.timezone, this.targetRanges).toObject(),
          }
        }
        if (item.kind === 'entry') {
          const { kind, entry } = item
          return {
            kind,
            ...new LogEntryTransformer(entry, this.viewer, this.vivarium).toObject(),
          }
        }
        const { kind, deviceDay } = item
        const { measureType, device, count, min, max, average } = deviceDay
        return {
          kind,
          device,
          measureType: this.pick(measureType, ['code', 'unit', 'decimals']),
          count,
          min,
          max,
          average,
          ...aggregateStatus(deviceDay, this.targetRanges.get(measureType.id)),
        }
      }),
    }
  }
}
