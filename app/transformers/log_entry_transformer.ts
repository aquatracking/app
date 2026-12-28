import { iso } from '#helpers/instants'
import type User from '#models/user'
import type LogEntry from '#models/log_entry'
import PhotoTransformer from '#transformers/photo_transformer'
import type Vivarium from '#models/vivarium'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * What an "inhabitants" entry shows of the number of its inhabitant
 * (docs/features/17-population.md): the number after it, and the
 * difference of a count of a counted inhabitant with the number before
 * it, with its sign; none without entry before it, nor when it is 0.
 * "inhabitant" must be preloaded, and the counts read by
 * InhabitantService ("$extras").
 */
export function populationOf(entry: LogEntry) {
  const after = entry.$extras.count_after
  if (!entry.inhabitantId || after === undefined || after === null) {
    return { countAfter: null, difference: null }
  }
  const before = entry.$extras.count_before
  const difference =
    entry.movement === 'census' && entry.inhabitant?.counted && before !== null
      ? Number(after) - Number(before)
      : 0
  return { countAfter: Number(after), difference: difference === 0 ? null : difference }
}

/**
 * An entry of the log on the activity page (docs/features/13-log.md) and on
 * the page of an inhabitant (docs/features/17-population.md). "author",
 * "inhabitant" and "photos", with their authors, must be preloaded.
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
   * "inhabitant", "countAfter" and "difference": those of an
   * "inhabitants" entry, null otherwise (populationOf). "photos": in the
   * order they were sent (docs/features/23-log-photos.md).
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
        'inhabitantId',
        'movement',
        'quantity',
      ]),
      inhabitant: this.resource.inhabitant
        ? { id: this.resource.inhabitant.id, displayName: this.resource.inhabitant.displayName }
        : null,
      ...populationOf(this.resource),
      occurredAt: iso(occurredAt),
      localOccurredAt: occurredAt.setZone(this.viewer.timezone).toFormat("yyyy-MM-dd'T'HH:mm"),
      waterChangePercent: this.resource.waterChangePercent(this.vivarium.volumeLiters),
      author:
        shared || authorId !== this.viewer.id
          ? { name: this.resource.author?.displayName ?? null }
          : null,
      photos: this.resource.photos.map((photo) =>
        new PhotoTransformer(photo, this.viewer, this.vivarium).toObject()
      ),
    }
  }
}
