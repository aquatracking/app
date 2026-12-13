import app from '@adonisjs/core/services/app'
import type Vivarium from '#models/vivarium'
import { ToolRefusal, UUID } from '#mcp/tool'
import type { AssistantContext } from '#mcp/context'
import { InhabitantService } from '#services/inhabitant_service'

/**
 * Shared by the tools of the population (docs/features/17-population.md,
 * "Assistants").
 */

export function inhabitantNotFound(context: AssistantContext) {
  return new ToolRefusal(
    'E_INHABITANT_NOT_FOUND',
    context.i18n.t('assistant.errors.inhabitant_not_found')
  )
}

/**
 * Refuses an id of an inhabitant that is not a UUID, which cannot be one,
 * as "inhabitant not found". The service checks the others under lock.
 */
export function checkInhabitantId(context: AssistantContext, id: string | undefined) {
  if (id !== undefined && !UUID.test(id)) {
    throw inhabitantNotFound(context)
  }
}

/**
 * The inhabitant of the vivarium with this id and its number, or
 * "inhabitant not found": also for an id that is not a UUID or of another
 * vivarium.
 */
export async function findInhabitant(context: AssistantContext, vivarium: Vivarium, id: string) {
  checkInhabitantId(context, id)
  const service = await app.container.make(InhabitantService)
  const inhabitant = await service.find(vivarium, id)
  if (!inhabitant) {
    throw inhabitantNotFound(context)
  }
  return inhabitant
}
