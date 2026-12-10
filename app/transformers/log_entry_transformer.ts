import { iso } from '#helpers/instants'
import type User from '#models/user'
import type LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * An entry of the log on the log page (docs/features/13-log.md). "author"
 * must be preloaded.
 */
export default class LogEntryTransformer extends BaseTransformer<LogEntry> {
  /**
   * @param viewer The signed-in user: their time zone, and whose entries
   * need no author.
   * @param vivarium The vivarium of the entry, with its number of members
   * ("$extras.membersCount", scope "withSharing") and its current volume,
   * for the share of a water change.
   */
  constructor(
    resource: LogEntry,
    protected viewer: User,
    protected vivarium: Vivarium
  ) {
    super(resource)
  }

  /**
   * The entry with its instant in UTC and, for its form, in the local
   * time of the viewer as a "datetime-local" field expects it. The page
   * groups the entries by the day of the latter.
   *
   * "waterChangePercent": LogEntry.waterChangePercent. "recurringTaskId":
   * the recurring task it completes (docs/features/15-routine.md). "author" is null
   * when it is not shown: on a vivarium without member, the entries of the
   * viewer. Its name is null once the account is deleted.
   */
  toObject() {
    const { authorId, occurredAt } = this.resource
    const shared = Number(this.vivarium.$extras.membersCount) > 0
    return {
      ...this.pick(this.resource, [
        'id',
        'category',
        'volumeLiters',
        'productName',
        'dose',
        'doseUnit',
        'task',
        'comment',
        'recurringTaskId',
      ]),
      occurredAt: iso(occurredAt),
      localOccurredAt: occurredAt.setZone(this.viewer.timezone).toFormat("yyyy-MM-dd'T'HH:mm"),
      waterChangePercent: this.resource.waterChangePercent(this.vivarium.volumeLiters),
      author:
        shared || authorId !== this.viewer.id
          ? { name: this.resource.author?.displayName ?? null }
          : null,
    }
  }
}
