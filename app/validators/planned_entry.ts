import vine from '@vinejs/vine'
import type { Infer } from '@vinejs/vine/types'
import type { VivariumKind } from '#models/vivarium'
import { entryFields } from '#validators/log_entry'
import { localDate } from '#validators/rules/local_date'
import { instructionsField } from '#validators/recurring_task'

/**
 * Metadata of the planned entry validator: the time zone of the user,
 * the kind of the vivarium, and the date of the edited planned entry
 * (undefined for a new one), accepted unchanged.
 */
type Meta = {
  timezone: string
  kind: VivariumKind
  editedDueOn?: string | null
}

/**
 * A planned entry, new or edited (docs/features/15-routine.md): its
 * template, the fields of a log entry all optional, its instructions
 * and its optional
 * date, today or later when it is new. Its category may change: the
 * fields the new one does not have are emptied.
 */
export const plannedEntryValidator = vine.withMetaData<Meta>().create({
  ...entryFields(false),
  instructions: instructionsField(),
  dueOn: vine
    .string()
    .trim()
    .use(
      localDate({
        timezone: (meta: Meta) => meta.timezone,
        kept: (meta: Meta) => meta.editedDueOn ?? null,
      })
    )
    .optional(),
})

export type PlannedEntryData = Infer<typeof plannedEntryValidator>
