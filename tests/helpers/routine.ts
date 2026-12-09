import { DateTime } from 'luxon'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import type { DoseUnit, LogCategory } from '#catalog/log_categories'
import { renderedPage, textOf } from '#tests/helpers/responses'

/**
 * Recurring tasks, planned entries and the agenda, for the tests of
 * docs/features/15-routine.md.
 */

type Template = {
  category: LogCategory
  volumeLiters?: number
  productName?: string
  dose?: number
  doseUnit?: DoseUnit
  task?: string
  comment?: string
}

type Recurrence = {
  frequency: 'day' | 'week' | 'month'
  interval?: number
  weekdays?: number[]
  monthDay?: number
  monthWeek?: number
  startsOn: string
  endsOn?: string
}

/**
 * A recurring task stored directly, every 1 by default.
 */
export function storeTask(vivarium: Vivarium, template: Template, recurrence: Recurrence) {
  return RecurringTask.create({
    vivariumId: vivarium.id,
    ...template,
    frequency: recurrence.frequency,
    interval: recurrence.interval ?? 1,
    weekdays: recurrence.weekdays ?? null,
    monthDay: recurrence.monthDay ?? null,
    monthWeek: recurrence.monthWeek ?? null,
    startsOn: DateTime.fromISO(recurrence.startsOn, { zone: 'utc' }),
    endsOn: recurrence.endsOn ? DateTime.fromISO(recurrence.endsOn, { zone: 'utc' }) : null,
  })
}

/**
 * A planned entry stored directly, without date unless given.
 */
export function storePlanned(vivarium: Vivarium, template: Template, dueOn?: string) {
  return PlannedEntry.create({
    vivariumId: vivarium.id,
    ...template,
    dueOn: dueOn ? DateTime.fromISO(dueOn, { zone: 'utc' }) : null,
  })
}

export function todoUrl(vivarium: Vivarium, qs = '') {
  return `/vivariums/${vivarium.id}/todo${qs}`
}

export function tasksUrl(vivarium: Vivarium, task?: { id: string }) {
  return `/vivariums/${vivarium.id}/recurring-tasks${task ? `/${task.id}` : ''}`
}

export function plannedUrl(vivarium: Vivarium, entry?: { id: string }) {
  return `/vivariums/${vivarium.id}/planned-entries${entry ? `/${entry.id}` : ''}`
}

/**
 * Sends a form of the routine as the "Plan" window does, from the "To
 * do" page.
 */
export function sendForm(
  client: ApiClient,
  user: User,
  method: 'post' | 'put' | 'delete',
  url: string,
  form: Record<string, unknown> = {},
  referer = url.split('/recurring-tasks')[0].split('/planned-entries')[0] + '/todo'
) {
  return client[method](url)
    .withInertia()
    .header('referer', referer)
    .json(form)
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

/**
 * The page "To do" of the vivarium, with its props.
 */
export async function todoPage(client: ApiClient, user: User, vivarium: Vivarium, qs = '') {
  const response = await client.get(todoUrl(vivarium, qs)).withInertia().loginAs(user)
  response.assertStatus(200)
  return response
}

export interface ItemProps {
  kind: string
  vivarium: { id: string; name: string }
  task: Record<string, any> | null
  entry: Record<string, any> | null
  measure: Record<string, any> | null
  codes: string[] | null
}

/**
 * A line of the agenda as "<kind> <title or code(s)> [mark]".
 */
export function itemLabel(item: ItemProps) {
  const template = item.task ?? item.entry
  if (template) {
    const mark = item.kind === 'projection' ? '' : template.mark ? ` ${markLabel(template.mark)}` : ''
    return `${item.kind} ${template.title}${mark}`
  }
  if (item.measure) {
    return `measure ${item.measure.code} ${item.measure.dueStatus}`
  }
  return `measures ${item.codes!.join(',')}`
}

export function markLabel(mark: { status: string; days: number } | null) {
  return mark ? `${mark.status}:${mark.days}` : 'none'
}

/**
 * The days of the agenda of the props: "<date>: <line> | <line>".
 */
export function daysOf(props: Record<string, unknown>) {
  return (props.agendaDays as { date: string; items: ItemProps[] }[]).map(
    ({ date, items }) => `${date}: ${items.map(itemLabel).join(' | ')}`
  )
}

export function dueOf(props: Record<string, unknown>) {
  return (props.agendaDue as ItemProps[]).map(itemLabel)
}

/**
 * Text of the page rendered by the server (SSR).
 */
export function pageText(response: ApiResponse) {
  return textOf(renderedPage(response))
}
