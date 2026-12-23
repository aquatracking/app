import { DateTime } from 'luxon'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import type Vivarium from '#models/vivarium'
import type { ApiClient } from '@japa/api-client'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import type { DoseUnit, LogCategory } from '#catalog/log_categories'
import { activityProps, activityUrl, itemsOf } from '#tests/helpers/activity'

/**
 * Vivariums with a log and its entries, for the tests of the log
 * (docs/features/13-log.md).
 */

/**
 * A user and their vivarium, set up on 2025-01-01: a freshwater aquarium
 * of 60 L unless told otherwise.
 */
export async function vivariumWithLog(
  attributes: Partial<Pick<Vivarium, 'kind' | 'waterType' | 'climate' | 'volumeLiters'>> = {},
  user?: User
) {
  const owner = user ?? (await UserFactory.create())
  const vivarium = await VivariumFactory.merge({
    userId: owner.id,
    startedOn: DateTime.fromISO('2025-01-01'),
    volumeLiters: 60,
    ...attributes,
  }).create()
  return { user: owner, vivarium }
}

/**
 * A terrarium, which has neither water change nor top-off.
 */
export function terrarium(user?: User) {
  return vivariumWithLog(
    { kind: 'terrarium', waterType: null, climate: 'tropical', volumeLiters: null },
    user
  )
}

type Fields = {
  volumeLiters?: number
  productName?: string
  dose?: number
  doseUnit?: DoseUnit
  task?: string
  comment?: string
}

/**
 * An entry stored directly, at a UTC instant ("2026-01-15T17:00:00Z"),
 * with its author, or none for a deleted account.
 */
export function storeEntry(
  vivarium: Vivarium,
  author: User | null,
  category: LogCategory,
  occurredAt: string,
  fields: Fields = {}
) {
  return LogEntry.create({
    vivariumId: vivarium.id,
    authorId: author?.id ?? null,
    category,
    occurredAt: DateTime.fromISO(occurredAt, { zone: 'utc' }),
    ...fields,
  })
}

const FIELDS = ['volumeLiters', 'productName', 'dose', 'doseUnit', 'task', 'comment'] as const

/**
 * Entries of the vivarium as "<UTC instant> <category> <field>=<value>…",
 * with their filled fields only, sorted.
 */
export async function entriesOf(vivarium: Vivarium) {
  const entries = await LogEntry.query().where('vivarium_id', vivarium.id)
  return entries
    .map((entry) =>
      [
        entry.occurredAt.toUTC().toISO({ suppressMilliseconds: true }),
        entry.category,
        ...FIELDS.filter((field) => entry[field] !== null).map(
          (field) => `${field}=${entry[field]}`
        ),
      ].join(' ')
    )
    .sort()
}

export type EntryForm = Record<string, string | null>

export function logUrl(vivarium: Vivarium) {
  return `/vivariums/${vivarium.id}/log`
}

/**
 * Submits the form of a new entry, from the dashboard, or from the
 * activity page with its context as "activity" in the query string.
 */
export function postEntry(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  form: EntryForm,
  qs: Record<string, string | number> = {}
) {
  return client
    .post(logUrl(vivarium))
    .qs(qs)
    .withInertia()
    .header('referer', qs.activity ? activityUrl(vivarium) : `/vivariums/${vivarium.id}`)
    .json(form)
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

/**
 * Submits the form of an edited entry, from the activity page, with
 * its context as "activity" in the query string.
 */
export function putEntry(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  entryId: string,
  form: EntryForm,
  qs: Record<string, string | number> = {}
) {
  return client
    .put(`${logUrl(vivarium)}/${entryId}`)
    .qs(qs)
    .withInertia()
    .header('referer', activityUrl(vivarium))
    .json(form)
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

export function deleteEntry(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  entryId: string,
  qs: Record<string, string | number> = {}
) {
  return client
    .delete(`${logUrl(vivarium)}/${entryId}`)
    .qs(qs)
    .withInertia()
    .header('referer', activityUrl(vivarium))
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

/**
 * The entries of a page of the log tab of the activity of the vivarium,
 * as the user receives them.
 */
export async function logEntries(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  qs: Record<string, string> = {}
) {
  const { days } = await activityProps(client, user, vivarium, { tab: 'log', ...qs })
  return itemsOf(days, 'entry')
}

/**
 * A prop loaded on demand, by a partial reload of a page.
 */
export async function reloadedProp<Value>(
  client: ApiClient,
  user: User,
  url: string,
  component: string,
  prop: string
) {
  const response = await client
    .get(url)
    .withInertia()
    .header('x-inertia-partial-component', component)
    .header('x-inertia-partial-data', prop)
    .loginAs(user)
  response.assertStatus(200)
  return (response.inertiaProps as Record<string, unknown>)[prop] as Value
}
