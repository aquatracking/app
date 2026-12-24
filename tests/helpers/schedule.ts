import { DateTime } from 'luxon'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import app from '@adonisjs/core/services/app'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import TrackedMeasure, {
  NO_SCHEDULE,
  NO_TARGET_RANGE,
  type DueStatus,
  type Schedule,
  type TargetRange,
} from '#models/tracked_measure'
import { renderedPage, textOf } from '#tests/helpers/responses'

/**
 * Schedules and levels of tracked measures, for the tests of
 * docs/features/14-measure-schedule.md.
 */

/**
 * The tracked measure of a type on a vivarium, as stored.
 */
export async function trackedMeasureOf(vivarium: Vivarium, code: string) {
  return TrackedMeasure.query()
    .where('vivarium_id', vivarium.id)
    .whereHas('measureType', (query) => query.where('code', code))
    .preload('measureType')
    .firstOrFail()
}

export async function scheduleOf(vivarium: Vivarium, code: string) {
  const trackedMeasure = await trackedMeasureOf(vivarium, code)
  return trackedMeasure.schedule
}

/**
 * The schedules of the tracked measures of a vivarium, by code, as
 * "[measureEveryDays, staleAfterDays]".
 */
export async function schedulesOf(vivarium: Vivarium) {
  const trackedMeasures = await TrackedMeasure.query()
    .where('vivarium_id', vivarium.id)
    .preload('measureType')
  return Object.fromEntries(
    trackedMeasures.map(({ measureType, measureEveryDays, staleAfterDays }) => [
      measureType.code,
      [measureEveryDays, staleAfterDays],
    ])
  )
}

/**
 * Replaces the schedule of a tracked measure, a duration not given being
 * missing, and keeps its target range.
 */
export async function setSchedule(vivarium: Vivarium, code: string, schedule: Partial<Schedule>) {
  const trackedMeasure = await trackedMeasureOf(vivarium, code)
  const service = await app.container.make(TrackedMeasureService)
  await service.setRangesAndSchedule(vivarium, trackedMeasure, {
    ...trackedMeasure.targetRange,
    ...NO_SCHEDULE,
    ...schedule,
  })
  return trackedMeasure
}

/**
 * Gives a tracked type its target range and alert limits, none for those
 * missing, and keeps its schedule.
 */
export async function setRange(vivarium: Vivarium, code: string, range: Partial<TargetRange>) {
  const trackedMeasure = await trackedMeasureOf(vivarium, code)
  const service = await app.container.make(TrackedMeasureService)
  await service.setRangesAndSchedule(vivarium, trackedMeasure, {
    ...trackedMeasure.schedule,
    ...NO_TARGET_RANGE,
    ...range,
  })
  return trackedMeasure
}

export type RangesAndScheduleForm = Partial<Record<keyof (TargetRange & Schedule), string>>

/**
 * The six fields of the "Ranges and schedule" dialog, empty.
 */
export const EMPTY_FORM = {
  alertMin: '',
  targetMin: '',
  targetMax: '',
  alertMax: '',
  measureEveryDays: '',
  staleAfterDays: '',
}

export function trackedMeasuresPage(vivarium: Vivarium) {
  return `/vivariums/${vivarium.id}/tracked-measures`
}

/**
 * Submits the "Ranges and schedule" dialog exactly as given.
 */
export function putRangesAndSchedule(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  trackedMeasureId: string,
  form: RangesAndScheduleForm
) {
  return client
    .put(`${trackedMeasuresPage(vivarium)}/${trackedMeasureId}`)
    .withInertia()
    .header('referer', trackedMeasuresPage(vivarium))
    .form(form)
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

/**
 * Submits the dialog with its six fields, those not given being empty.
 */
export function saveRangesAndSchedule(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  trackedMeasureId: string,
  form: RangesAndScheduleForm
) {
  return putRangesAndSchedule(client, user, vivarium, trackedMeasureId, { ...EMPTY_FORM, ...form })
}

/**
 * UTC instant a duration before another one ("2026-06-15T12:00:00Z").
 */
export function before(instant: string, duration: { days?: number; minutes?: number }) {
  return DateTime.fromISO(instant, { zone: 'utc' })
    .minus(duration)
    .toISO({ suppressMilliseconds: true })!
}

/**
 * Counts the queries of a request.
 */
export async function countQueries(send: () => PromiseLike<unknown>) {
  let queries = 0
  const count = () => queries++
  db.connection().getWriteClient().on('query', count)
  await send()
  db.connection().getWriteClient().off('query', count)
  return queries
}

export interface TileProps {
  measureType: { code: string }
  targetRange: TargetRange
  status: string | null
  dueStatus: DueStatus | null
  last: { value: number; measuredAt: string } | null
}

/**
 * The level of each tile of the dashboard of a vivarium, by code, as the
 * user receives them.
 */
export async function dueStatusesOf(client: ApiClient, user: User, vivarium: Vivarium) {
  const response = await client.get(`/vivariums/${vivarium.id}`).withInertia().loginAs(user)
  response.assertStatus(200)
  return Object.fromEntries(
    (response.inertiaProps.tiles as TileProps[]).map(({ measureType, dueStatus }) => [
      measureType.code,
      dueStatus,
    ])
  )
}

export interface HomeProps {
  vivariums: {
    id: string
    name: string
    statusCounts: { alert: number; watch: number }
    allOnTarget: boolean
    lastMeasuredAt: string | null
    lastDeviceMeasuredAt: string | null
  }[]
  todo: {
    id: string
    name: string
    overdueCount: number
    overdueDays: number | null
    todayCount: number
    staleCount: number
    dueCount: number
  }[]
}

/**
 * Props of the home page of a user.
 */
export async function homeProps(client: ApiClient, user: User) {
  const response = await client.get('/').withInertia().loginAs(user)
  response.assertStatus(200)
  return response.inertiaProps as unknown as HomeProps
}

/**
 * The lines of the "To do" list of a user, as "<name> stale=<count>
 * due=<count>".
 */
export async function todoOf(client: ApiClient, user: User) {
  const { todo } = await homeProps(client, user)
  return todo.map(({ name, staleCount, dueCount }) => `${name} stale=${staleCount} due=${dueCount}`)
}

/**
 * Each line of the "To do" list as rendered by the server (SSR): the
 * address of its link and its text.
 */
export function renderedTodo(response: ApiResponse) {
  return [
    ...renderedPage(response).matchAll(
      /<li[^>]*\sdata-todo[^>]*>\s*<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g
    ),
  ].map(([, href, line]) => ({ href: href.replace(/&amp;/g, '&'), text: textOf(line) }))
}

/**
 * Text of each tile of the dashboard as rendered by the server (SSR), by
 * the code of its type: a tile is the link to the chart of its type.
 */
export function renderedTiles(response: ApiResponse) {
  return Object.fromEntries(
    [...renderedPage(response).matchAll(/<a[^>]*href="[^"]*\/charts\/(\w+)"[^>]*>(.*?)<\/a>/g)].map(
      ([, code, tile]) => [code, textOf(tile)]
    )
  )
}

/**
 * Counts the calls of a method of a service while "run" runs.
 */
export async function countCalls<Service extends object>(
  service: { prototype: Service },
  method: keyof Service,
  run: () => Promise<unknown>
) {
  const original = service.prototype[method] as (...args: unknown[]) => unknown
  let calls = 0
  service.prototype[method] = function (this: Service, ...args: unknown[]) {
    calls++
    return original.apply(this, args)
  } as Service[keyof Service]
  try {
    await run()
  } finally {
    service.prototype[method] = original as Service[keyof Service]
  }
  return calls
}
