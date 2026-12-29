import { DateTime } from 'luxon'
import { APP_VERSION } from '#helpers/app_version'
import type ConnectedApp from '#models/connected_app'
import i18nManager from '@adonisjs/i18n/services/main'
import { McpServer } from '@modelcontextprotocol/server'
import type { AssistantContext } from '#mcp/context'
import { registerGetSeries } from '#mcp/tools/get_series'
import { registerGetVivarium } from '#mcp/tools/get_vivarium'
import { registerListReadings } from '#mcp/tools/list_readings'
import { registerCreateReading } from '#mcp/tools/create_reading'
import { registerUpdateReading } from '#mcp/tools/update_reading'
import { registerListVivariums } from '#mcp/tools/list_vivariums'
import { registerSetTargetRange } from '#mcp/tools/set_target_range'
import { registerListLogEntries } from '#mcp/tools/list_log_entries'
import { registerCreateLogEntry } from '#mcp/tools/create_log_entry'
import { registerUpdateLogEntry } from '#mcp/tools/update_log_entry'
import { registerListLogSuggestions } from '#mcp/tools/list_log_suggestions'
import { registerListAgenda } from '#mcp/tools/list_agenda'
import { registerListRecurringTasks } from '#mcp/tools/list_recurring_tasks'
import { registerListPlannedEntries } from '#mcp/tools/list_planned_entries'
import { registerCreateRecurringTask } from '#mcp/tools/create_recurring_task'
import { registerUpdateRecurringTask } from '#mcp/tools/update_recurring_task'
import { registerCreatePlannedEntry } from '#mcp/tools/create_planned_entry'
import { registerUpdatePlannedEntry } from '#mcp/tools/update_planned_entry'
import { registerListInhabitants } from '#mcp/tools/list_inhabitants'
import { registerListPhotos } from '#mcp/tools/list_photos'
import { registerGetPhoto } from '#mcp/tools/get_photo'
import { registerCreateInhabitant } from '#mcp/tools/create_inhabitant'
import { registerUpdateInhabitant } from '#mcp/tools/update_inhabitant'

/**
 * The MCP server of a call, for its connected app
 * (docs/features/08-mcp.md): tools only, the writing ones only with the
 * "write" right. The app's user must be preloaded. The server is built
 * for each call: its context carries the instant of the call.
 */
export function createMcpServer(connectedApp: ConnectedApp) {
  const user = connectedApp.user
  const context: AssistantContext = {
    app: connectedApp,
    timezone: user.timezone,
    i18n: i18nManager.locale(user.locale),
    now: DateTime.now(),
  }
  const server = new McpServer(
    { name: 'AquaTracking', version: APP_VERSION },
    {
      instructions:
        'AquaTracking tracks the water and climate parameters of the user\'s tanks (aquariums, terrariums, paludariums), and keeps the log of what was done to each tank: water changes, top-offs, products added, maintenance, pruning, notes. Start with list_vivariums to get the tanks, the user\'s time zone and local time, and which parameters of each tank are due to be measured again or stale. Each tank has a routine of recurring tasks (list_recurring_tasks) and planned entries to do once, with or without a date (list_planned_entries); list_agenda tells what is due and what is coming up, on a tank or on all of them. A recurring task or a planned entry is done by creating its log entry with create_log_entry and its recurringTaskId or plannedEntryId. Each tank has a population (list_inhabitants): its inhabitants, fauna and flora, a group of one species or a single named individual, whose number follows the "inhabitants" entries of the log (arrivals, births, deaths, removals, censuses) recorded with create_log_entry; a new inhabitant is added with create_inhabitant. A planned inhabitant, expected but not in the tank yet, is created with create_inhabitant and planned: true, and arrives when its planned entry is done with create_log_entry and its plannedEntryId. Each tank has photos, in its gallery or hidden, some attached to an entry of the log (list_photos); get_photo gives the image of one, to look at the tank, its inhabitants or a problem. Photos are read only. Dates sent to tools are local times in that zone. Nothing can be deleted through these tools.',
    }
  )

  registerListVivariums(server, context)
  registerGetVivarium(server, context)
  registerListReadings(server, context)
  registerGetSeries(server, context)
  registerListLogEntries(server, context)
  registerListLogSuggestions(server, context)
  registerListRecurringTasks(server, context)
  registerListPlannedEntries(server, context)
  registerListAgenda(server, context)
  registerListInhabitants(server, context)
  registerListPhotos(server, context)
  registerGetPhoto(server, context)
  if (connectedApp.canWrite) {
    registerCreateReading(server, context)
    registerUpdateReading(server, context)
    registerSetTargetRange(server, context)
    registerCreateLogEntry(server, context)
    registerUpdateLogEntry(server, context)
    registerCreateRecurringTask(server, context)
    registerUpdateRecurringTask(server, context)
    registerCreatePlannedEntry(server, context)
    registerUpdatePlannedEntry(server, context)
    registerCreateInhabitant(server, context)
    registerUpdateInhabitant(server, context)
  }
  return server
}
