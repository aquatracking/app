import { z } from 'zod'
import type { DateTime } from 'luxon'
import type Vivarium from '#models/vivarium'
import app from '@adonisjs/core/services/app'
import { readingValidator } from '#validators/reading'
import { assistantInstant, type AssistantContext } from '#mcp/context'
import { ReadingService, type Reading } from '#services/reading_service'

/**
 * Values of a reading sent by an assistant: numbers keyed by parameter
 * code.
 */
export const valuesSchema = z
  .record(z.string(), z.number())
  .describe('Values keyed by parameter code, e.g. {"ph": 7.2, "kh": 6}')

/**
 * The note of a reading, as free text.
 */
export const noteSchema = z
  .string()
  .describe('Note of the reading, up to 2000 characters, e.g. "Before the water change"')

/**
 * A local date and time without offset, in the time zone of the user.
 */
export const localDateTimeSchema = z
  .string()
  .describe(
    'Local date and time in the user\'s time zone, without offset or "Z", e.g. "2026-11-29T08:30"'
  )

/**
 * Validates a reading of an assistant with the validator of the reading
 * form (docs/features/06-measures.md): the same rules and messages, in
 * the language of the user. Values are sent to it as the text of the
 * form fields.
 */
export async function validateReading(
  context: AssistantContext,
  vivarium: Vivarium,
  data: { measuredAt: string; values: Record<string, number>; note?: string | null },
  reading?: Reading
) {
  const service = await app.container.make(ReadingService)
  return readingValidator.validate(
    {
      measuredAt: data.measuredAt,
      values: Object.fromEntries(
        Object.entries(data.values).map(([code, value]) => [code, String(value)])
      ),
      note: data.note,
    },
    {
      meta: {
        timezone: context.timezone,
        startedOn: vivarium.startedOn.toISODate()!,
        editedMeasuredAt: reading?.measuredAt ?? null,
        measureTypes: await service.fieldTypes(vivarium, reading),
      },
      messagesProvider: context.i18n.createMessagesProvider(),
    }
  )
}

/**
 * The local date and time of an instant, as the reading form shows it.
 */
export function localDateTime(instant: DateTime, timezone: string) {
  return assistantInstant(instant, timezone).local
}
