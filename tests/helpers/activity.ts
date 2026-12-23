import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import VivariumMember from '#models/vivarium_member'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { UserFactory } from '#database/factories/user_factory'
import type ReadingTransformer from '#transformers/reading_transformer'
import type { InferData, InferVariants } from '@adonisjs/core/types/transformers'
import type ActivityDayTransformer from '#transformers/activity_day_transformer'

/**
 * The activity page of a vivarium, for the tests of the activity
 * (docs/features/20-activity.md), of the readings (06), of the sensors
 * (12) and of the log (13).
 */

export type ActivityQs = Record<string, string>

type ActivityDay = InferData<ActivityDayTransformer>

/**
 * An item of a day, as the page receives it.
 */
export type Item = ActivityDay['items'][number]
type ItemOf<Kind extends Item['kind']> = Extract<Item, { kind: Kind }>

export interface ActivityProps {
  tab: string
  tabs: { tab: string; qs: ActivityQs }[]
  filters: { type: string | null; category: string | null; device: string | null }
  date: string | null
  today: string
  types: { code: string }[] | null
  devices: { id: string; name: string }[] | null
  days: ActivityDay[]
  older: ActivityQs | null
  newer: ActivityQs | null
  activity: string
  editedReading: InferVariants<ReadingTransformer>['forEdit'] | null
  editedFields: { code: string }[]
  readingFields: { code: string }[]
  logCategories: { code: string }[]
}

export function activityUrl(vivarium: Vivarium) {
  return `/vivariums/${vivarium.id}/activity`
}

/**
 * The page as the user receives it.
 */
export async function activityProps(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  qs: ActivityQs = {}
) {
  const response = await client.get(activityUrl(vivarium)).qs(qs).withInertia().loginAs(user)
  response.assertStatus(200)
  response.assertInertiaComponent('activity/index')
  return response.inertiaProps as unknown as ActivityProps
}

/**
 * The page as rendered by the server (SSR).
 */
export async function activityPage(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  qs: ActivityQs = {}
) {
  const response = await client.get(activityUrl(vivarium)).qs(qs).loginAs(user)
  response.assertStatus(200)
  return response
}

/**
 * Texts of the rows of the page as rendered by the server (SSR): the
 * readings, the log entries or the days of the sensors.
 */
function renderedRows(response: ApiResponse, attribute: string) {
  const row = new RegExp(`<li[^>]*\\s${attribute}[=\\s>][\\s\\S]*?</li>`, 'g')
  return [...renderedPage(response).matchAll(row)].map(([html]) => textOf(html))
}

export function renderedReadings(response: ApiResponse) {
  return renderedRows(response, 'data-reading')
}

export function renderedEntries(response: ApiResponse) {
  return renderedRows(response, 'data-entry')
}

export function renderedDeviceDays(response: ApiResponse) {
  return renderedRows(response, 'data-device-day')
}

/**
 * Marks of the statuses of the page as rendered by the server (SSR), as
 * "<status>: <label>".
 */
export function renderedMarks(response: ApiResponse) {
  return [
    ...renderedPage(response).matchAll(/<span[^>]*\sdata-status="(\w+)"[^>]*>([\s\S]*?)<\/span>/g),
  ].map(([, status, label]) => `${status}: ${textOf(label)}`)
}

/**
 * Days of the page as rendered by the server (SSR): their local date and
 * their header.
 */
export function renderedDays(response: ApiResponse) {
  return [
    ...renderedPage(response).matchAll(
      /<section[^>]*\sdata-day="([^"]*)"[^>]*>\s*<h2[^>]*>([\s\S]*?)<\/h2>/g
    ),
  ].map(([, date, header]) => `${date} ${textOf(header)}`)
}

/**
 * The items of one kind, from the most recent.
 */
export function itemsOf<Kind extends Item['kind']>(days: ActivityDay[], kind: Kind) {
  return days
    .flatMap(({ items }) => items)
    .filter((item): item is ItemOf<Kind> => item.kind === kind)
}

/**
 * The days as "<date>: <time>Z <item>, …": the values of a reading by
 * type, the category of an entry, the sensor and the type of a day of a
 * sensor.
 */
export function outline(days: ActivityDay[]) {
  return days.map(({ date, items }) => `${date}: ${items.map(outlineItem).join(', ')}`)
}

function outlineItem(item: Item) {
  switch (item.kind) {
    case 'reading':
      return [
        item.measuredAt.slice(11, 16),
        ...item.measures.map(({ measureType, value }) => `${measureType.code}=${value}`),
      ].join(' ')
    case 'entry':
      return `${item.occurredAt.slice(11, 16)} ${item.category}`
    case 'device':
      return `${item.device.name} ${item.measureType.code}`
  }
}

/**
 * A member of the vivarium, in English and in UTC unless told otherwise.
 */
export async function memberOf(
  vivarium: Vivarium,
  attributes: Partial<Pick<User, 'timezone' | 'locale'>> = {}
) {
  const member = await UserFactory.merge(attributes).create()
  await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })
  return member
}

/**
 * A prop of the page loaded on demand, by a partial reload.
 */
export async function activityDetail<Value>(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  prop: 'deviceDay' | 'deviceHour' | 'periodCount',
  qs: ActivityQs
) {
  const response = await client
    .get(activityUrl(vivarium))
    .qs(qs)
    .withInertia()
    .header('x-inertia-partial-component', 'activity/index')
    .header('x-inertia-partial-data', prop)
    .loginAs(user)
  response.assertStatus(200)
  return (response.inertiaProps as Record<string, unknown>)[prop] as Value
}
