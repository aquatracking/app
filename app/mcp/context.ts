import type { DateTime } from 'luxon'
import type { I18n } from '@adonisjs/i18n'
import { iso } from '#helpers/instants'
import type ConnectedApp from '#models/connected_app'

/**
 * What a tool of the MCP server knows of its call: the connected app,
 * its user, their time zone and language (docs/features/08-mcp.md), and
 * the instant of the call, taken once and shared by all it computes
 * (docs/features/14-measure-schedule.md).
 */
export interface AssistantContext {
  app: ConnectedApp
  timezone: string
  i18n: I18n
  now: DateTime
}

/**
 * An instant as sent to an assistant: in UTC, which identifies a
 * reading, and in the local time of the user, as a reading is entered.
 */
export function assistantInstant(instant: DateTime, timezone: string) {
  return {
    utc: iso(instant),
    local: instant.setZone(timezone).toFormat("yyyy-MM-dd'T'HH:mm"),
  }
}

/**
 * A value as sent to an assistant: its type, label and unit.
 */
export function assistantValue(
  measureType: { code: string; unit: string },
  value: number,
  i18n: I18n
) {
  return {
    code: measureType.code,
    label: i18n.t(`measure_types.${measureType.code}.label`),
    unit: measureType.unit,
    value,
  }
}
