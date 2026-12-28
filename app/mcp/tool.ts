import { DateTime } from 'luxon'
import Vivarium from '#models/vivarium'
import { errors as vineErrors } from '@vinejs/vine'
import { Bouncer, errors as bouncerErrors } from '@adonisjs/bouncer'
import logger from '@adonisjs/core/services/logger'
import { errors as lucidErrors } from '@adonisjs/lucid'
import VivariumPolicy from '#policies/vivarium_policy'
import type { AssistantContext } from '#mcp/context'
import { BaseSerializer } from '@adonisjs/core/transformers'
import ArchivedVivariumException from '#exceptions/archived_vivarium_exception'
import ReadingConflictException from '#exceptions/reading_conflict_exception'
import ReadingNoteTooLongException from '#exceptions/reading_note_too_long_exception'
import { READING_NOTE_MAX_LENGTH } from '#validators/reading'
import RoutineLinkException from '#exceptions/routine_link_exception'
import UnreadableImageException from '#exceptions/unreadable_image_exception'
import PopulationException from '#exceptions/population_exception'
import type { CallToolResult } from '@modelcontextprotocol/server'

/**
 * A refusal explained to the assistant in the language of the user: a
 * tool result in error, not a protocol error (docs/features/08-mcp.md).
 */
export class ToolRefusal extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
  }
}

/**
 * A result with an image, a JPEG file, sent as such to the assistant
 * (docs/features/23-log-photos.md).
 */
export class ResultWithImage {
  constructor(
    readonly result: unknown,
    readonly image: Buffer
  ) {}
}

/**
 * Serializes the transformers of a tool result, without wrapping.
 */
class AssistantSerializer extends BaseSerializer<{}> {
  wrap = undefined
  definePaginationMetaData(metaData: unknown) {
    return metaData as {}
  }
}
const serializer = new AssistantSerializer()

function serialize<Value>(value: Value) {
  return serializer.serializeWithoutWrapping(value as any) as Promise<unknown>
}

export const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

/**
 * A vivarium the user owns or is a member of, authorized for the action,
 * or a refusal: an unknown vivarium and one the user has no access to give the same "not
 * found", an archived one is refused for a change.
 */
export async function findVivarium(
  context: AssistantContext,
  id: string,
  action: 'view' | 'record' | 'update'
) {
  /**
   * An identifier that is not a UUID cannot be a vivarium.
   */
  const vivarium = UUID.test(id) ? await Vivarium.find(id) : null
  const notFound = new ToolRefusal(
    'E_VIVARIUM_NOT_FOUND',
    context.i18n.t('assistant.errors.vivarium_not_found')
  )
  if (!vivarium) {
    throw notFound
  }
  const bouncer = new Bouncer(context.app.user)
  try {
    await bouncer.with(VivariumPolicy).authorize(action, vivarium)
  } catch (error) {
    if (error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE && error.response.status === 404) {
      throw notFound
    }
    throw error
  }
  return vivarium
}

/**
 * Message of a refusal of the application, in the language of the user,
 * or null for an unexpected error.
 */
function refusalOf(error: unknown, context: AssistantContext): ToolRefusal | null {
  const { i18n } = context
  if (error instanceof ToolRefusal) {
    return error
  }
  if (error instanceof vineErrors.E_VALIDATION_ERROR) {
    const messages = (error.messages as { field: string; message: string }[]).map(
      ({ field, message }) => `${field}: ${message}`
    )
    return new ToolRefusal('E_VALIDATION_ERROR', messages.join('\n'))
  }
  if (error instanceof ReadingConflictException) {
    const types = new Intl.ListFormat(i18n.locale, { type: 'conjunction' }).format(
      error.codes.map((code) => i18n.t(`measure_types.${code}.label`))
    )
    return new ToolRefusal(error.code!, i18n.t(`errors.${error.code}`, { types }))
  }
  if (error instanceof ReadingNoteTooLongException) {
    const message = i18n.t(`errors.${error.code}`, { max: READING_NOTE_MAX_LENGTH })
    return new ToolRefusal(error.code!, `note: ${message}`)
  }
  /**
   * The task or the planned entry a log entry completes: not found (of
   * another vivarium, or deleted meanwhile) or of another category
   * (docs/features/15-routine.md).
   */
  if (error instanceof RoutineLinkException) {
    if (!error.isNotFound) {
      return new ToolRefusal(error.code!, `${error.field}: ${i18n.t(`errors.${error.code}`)}`)
    }
    return new ToolRefusal(
      error.code!,
      i18n.t(
        error.field === 'recurringTaskId'
          ? 'assistant.errors.recurring_task_not_found'
          : 'assistant.errors.planned_entry_not_found'
      )
    )
  }
  /**
   * A refusal of the population (docs/features/17-population.md): an
   * inhabitant not found, or a rule of its number, on its field.
   */
  if (error instanceof PopulationException) {
    if (error.isNotFound) {
      return new ToolRefusal(error.code!, i18n.t('assistant.errors.inhabitant_not_found'))
    }
    const message = error.translate(i18n, context.timezone)
    return new ToolRefusal(
      error.code!,
      error.details.notified ? message : `${error.field}: ${message}`
    )
  }
  if (error instanceof ArchivedVivariumException || error instanceof UnreadableImageException) {
    return new ToolRefusal(error.code!, i18n.t(`errors.${error.code}`))
  }
  if (error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE && error.response.translation) {
    return new ToolRefusal(
      error.response.translation.identifier.replace(/^errors\./, ''),
      i18n.t(error.response.translation.identifier)
    )
  }
  if (error instanceof lucidErrors.E_ROW_NOT_FOUND) {
    return new ToolRefusal('E_READING_NOT_FOUND', i18n.t('assistant.errors.reading_not_found'))
  }
  return null
}

/**
 * Runs a tool: its result as JSON text, with its image if any, a refusal as a result in error.
 * Each call is logged, without the values sent nor the token.
 */
export async function runTool(
  context: AssistantContext,
  tool: string,
  callback: () => Promise<unknown>
): Promise<CallToolResult> {
  const startedAt = DateTime.now()
  const log = {
    userId: context.app.userId,
    connectedAppId: context.app.id,
    client: new URL(context.app.clientId).host,
    tool,
  }
  try {
    const returned = await callback()
    const { result, image } =
      returned instanceof ResultWithImage ? returned : { result: returned, image: null }
    const text = JSON.stringify(await serialize(result))
    logger.info(
      { ...log, outcome: 'success', durationMs: DateTime.now().diff(startedAt).milliseconds },
      'MCP tool call'
    )
    return {
      content: [
        { type: 'text', text },
        ...(image
          ? [
              {
                type: 'image' as const,
                data: image.toString('base64'),
                mimeType: 'image/jpeg',
              },
            ]
          : []),
      ],
    }
  } catch (error) {
    const refusal = refusalOf(error, context)
    const durationMs = DateTime.now().diff(startedAt).milliseconds
    if (!refusal) {
      /**
       * Only the name, code and message of the error: a database error
       * may carry the row, with the values sent, in its other properties.
       */
      const { name, code, message } = (error ?? {}) as {
        name?: string
        code?: string
        message?: string
      }
      logger.error(
        { ...log, outcome: 'E_INTERNAL', durationMs, error: { name, code, message } },
        'MCP tool call'
      )
      return {
        isError: true,
        content: [{ type: 'text', text: context.i18n.t('assistant.errors.internal') }],
      }
    }
    logger.info({ ...log, outcome: refusal.code, durationMs }, 'MCP tool call')
    return { isError: true, content: [{ type: 'text', text: refusal.message }] }
  }
}
