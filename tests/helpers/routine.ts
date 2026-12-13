import { DateTime } from 'luxon'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import LogEntry from '#models/log_entry'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import type { DoseUnit, LogCategory, Movement } from '#catalog/log_categories'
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
  inhabitantId?: string
  movement?: Movement
  quantity?: number
  comment?: string
  instructions?: string
}

type Recurrence = {
  frequency: 'day' | 'week' | 'month'
  interval?: number
  weekdays?: readonly number[]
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
    weekdays: recurrence.weekdays ? [...recurrence.weekdays] : null,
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

/**
 * The props of the page "To do" of the vivarium.
 */
export async function todoProps(client: ApiClient, user: User, vivarium: Vivarium, qs = '') {
  const response = await todoPage(client, user, vivarium, qs)
  return response.inertiaProps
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
    const mark =
      item.kind === 'projection' ? '' : template.mark ? ` ${markLabel(template.mark)}` : ''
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
 * The paragraphs of the page rendered by the server (SSR) that hold a
 * div: the browser closes a paragraph before a div, so the page moves
 * once hydrated.
 */
export function blocksInParagraphs(response: ApiResponse) {
  return [...renderedPage(response).matchAll(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?<div\b/g)].map(
    ([match]) => match.slice(0, 120)
  )
}

/**
 * Text of the page rendered by the server (SSR).
 */
export function pageText(response: ApiResponse) {
  return textOf(renderedPage(response))
}

/**
 * What a log entry of each category requires; an "inhabitants" one,
 * those of its task (requiredOf).
 */
const REQUIRED: Record<Exclude<LogCategory, 'inhabitants'>, Partial<LogEntry>> = {
  water_change: { volumeLiters: 10 },
  top_off: {},
  product: { productName: 'Product' },
  maintenance: { task: 'Task' },
  pruning: {},
  note: { comment: 'Note' },
}

/**
 * A log entry linked to a recurring task, stored directly at a UTC
 * instant, with what its category requires.
 */
export function storeLinked(
  vivarium: Vivarium,
  task: RecurringTask,
  occurredAt: string,
  author: User | null = null
) {
  return LogEntry.create({
    vivariumId: vivarium.id,
    authorId: author?.id ?? null,
    category: task.category,
    occurredAt: DateTime.fromISO(occurredAt, { zone: 'utc' }),
    recurringTaskId: task.id,
    ...requiredOf(task),
  })
}

/**
 * What a log entry linked to a task requires: for an "inhabitants" task,
 * its inhabitant, which it must have, and a count of its quantity or 1
 * when it has no movement.
 */
function requiredOf(task: RecurringTask): Partial<LogEntry> {
  if (task.category !== 'inhabitants') return REQUIRED[task.category]
  return {
    inhabitantId: task.inhabitantId,
    movement: task.movement ?? 'census',
    quantity: task.quantity ?? 1,
  }
}

export interface TaskProps {
  id: string
  title: string
  summary: string
  dueOn: string | null
  mark: { status: string; days: number } | null
  canComplete: boolean
  ended: boolean
  endedOn: string | null
  lastDoneOn: string | null
}

/**
 * The recurring tasks of the "Routine" tab, as the user receives them.
 */
export async function tasksOf(client: ApiClient, user: User, vivarium: Vivarium) {
  const response = await todoPage(client, user, vivarium, '?tab=routine')
  return response.inertiaProps.recurringTasks as TaskProps[]
}

/**
 * Where a task stands for the user: "<due date> <status>:<days>
 * [done]", "ended <date>" once ended.
 */
export async function stateOf(client: ApiClient, user: User, vivarium: Vivarium, id: string) {
  const tasks = await tasksOf(client, user, vivarium)
  const task = tasks.find((one) => one.id === id)!
  if (task.ended) {
    return `ended ${task.endedOn}`
  }
  return `${task.dueOn} ${markLabel(task.mark)}${task.canComplete ? ' done' : ''}`
}

/**
 * A slice of the agenda of the "To do" page or of the global agenda, by
 * partial reload.
 */
export async function agendaSlice(
  client: ApiClient,
  user: User,
  page: { url: string; component: 'todo/index' | 'agenda/index' },
  index: number
) {
  const response = await client
    .get(page.url)
    .qs({ slice: index })
    .withInertiaPartialReload(page.component, ['agendaDays', 'agendaNext'])
    .loginAs(user)
  response.assertStatus(200)
  return response
}
