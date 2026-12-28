import { DateTime } from 'luxon'
import type User from '#models/user'
import LogEntry from '#models/log_entry'
import Inhabitant from '#models/inhabitant'
import type Vivarium from '#models/vivarium'
import app from '@adonisjs/core/services/app'
import type { Movement } from '#catalog/log_categories'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import { InhabitantService } from '#services/inhabitant_service'
import { renderedPage, textOf } from '#tests/helpers/responses'

/**
 * Inhabitants and their movements, for the tests of
 * docs/features/17-population.md.
 */

export function populationUrl(vivarium: Vivarium, inhabitant?: { id: string }) {
  return `/vivariums/${vivarium.id}/population${inhabitant ? `/${inhabitant.id}` : ''}`
}

/**
 * An inhabitant stored directly, without entry: fauna and counted unless
 * told otherwise.
 */
export function storeInhabitant(
  vivarium: Vivarium,
  card: Partial<Pick<Inhabitant, 'scientificName' | 'name' | 'kind' | 'counted'>> & {
    species: string
  }
) {
  return Inhabitant.create({ vivariumId: vivarium.id, kind: 'fauna', counted: true, ...card })
}

/**
 * An "inhabitants" entry stored directly, at a UTC instant
 * ("2026-01-15T17:00:00Z"), by the owner of the vivarium.
 */
export function storeMovement(
  inhabitant: Inhabitant,
  occurredAt: string,
  movement: Movement,
  quantity: number | null = null,
  extra: Partial<LogEntry> = {}
) {
  return LogEntry.create({
    vivariumId: inhabitant.vivariumId,
    authorId: extra.authorId ?? null,
    category: 'inhabitants',
    inhabitantId: inhabitant.id,
    movement,
    quantity,
    occurredAt: DateTime.fromISO(occurredAt, { zone: 'utc' }),
    ...extra,
  })
}

/**
 * The entries of an inhabitant as "<movement> <quantity|->", in the
 * order of their instant, then of their creation.
 */
export async function movementsOf(inhabitant: { id: string }) {
  const entries = await LogEntry.query()
    .where('inhabitant_id', inhabitant.id)
    .orderBy('occurred_at')
    .orderBy('id')
  return entries.map(
    (entry) =>
      `${entry.occurredAt.toUTC().toISO({ suppressMilliseconds: true })} ${entry.movement} ${entry.quantity ?? '-'}`
  )
}

/**
 * The current number of an inhabitant, read as the pages read it, and
 * whether it is a former one.
 */
export async function countOf(vivarium: Vivarium, inhabitant: { id: string }) {
  const service = await app.container.make(InhabitantService)
  const found = await service.find(vivarium, inhabitant.id)
  return found ? { count: found.currentCount, former: found.isFormer } : null
}

/**
 * Submits the window "New inhabitant", from the population.
 */
export function postInhabitant(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  form: Record<string, unknown>
) {
  return client
    .post(populationUrl(vivarium))
    .withInertia()
    .header('referer', populationUrl(vivarium))
    .json(form)
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

/**
 * Submits the window "Edit card", from the page of the inhabitant.
 */
export function putInhabitant(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  inhabitant: { id: string },
  form: Record<string, unknown>
) {
  return client
    .put(populationUrl(vivarium, inhabitant))
    .withInertia()
    .header('referer', populationUrl(vivarium, inhabitant))
    .json(form)
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

export function deleteInhabitant(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  inhabitant: { id: string }
) {
  return client
    .delete(populationUrl(vivarium, inhabitant))
    .withInertia()
    .header('referer', populationUrl(vivarium, inhabitant))
    .withCsrfToken()
    .loginAs(user)
    .redirects(0)
}

/**
 * The card of a new inhabitant with its first entry, as the window sends
 * it.
 */
export function newInhabitant(overrides: Record<string, unknown> = {}) {
  return {
    species: 'Neon tetra',
    scientificName: 'Paracheirodon innesi',
    kind: 'fauna',
    counted: true,
    movement: 'arrival',
    quantity: 12,
    occurredAt: '2026-01-15T18:00',
    ...overrides,
  }
}

/**
 * An "inhabitants" entry as the form of the log sends it.
 */
export function movementForm(
  inhabitant: { id: string },
  movement: Movement,
  quantity: number | string | null,
  occurredAt = '2026-01-20T18:00'
) {
  return {
    category: 'inhabitants',
    inhabitantId: inhabitant.id,
    movement,
    quantity: quantity === null ? null : String(quantity),
    occurredAt,
  }
}

export interface InhabitantProps {
  id: string
  displayName: string
  species: string
  scientificName: string | null
  name: string | null
  kind: string
  counted: boolean
  count: number
  former: boolean
  firstAt: string | null
  departedAt: string | null
}

/**
 * A current inhabitant on the population page.
 */
export interface RegisterProps extends InhabitantProps {
  lastChange: { occurredAt: string; difference: number | null } | null
  points: { occurredAt: string; count: number }[]
}

export interface PopulationEntryProps {
  id: string
  movement: string
  quantity: number | null
  countAfter: number | null
  difference: number | null
  occurredAt: string
  photos: { id: string }[]
}

/**
 * Props of the population page of the vivarium, for the user.
 */
export async function populationProps(client: ApiClient, user: User, vivarium: Vivarium) {
  const response = await client.get(populationUrl(vivarium)).withInertia().loginAs(user)
  response.assertStatus(200)
  return response.inertiaProps as unknown as {
    inhabitants: RegisterProps[]
    plannedInhabitants: InhabitantProps[]
    formerInhabitants: InhabitantProps[]
    speciesSuggestions?: unknown
  }
}

/**
 * Props of the page of an inhabitant, for the user.
 */
export async function inhabitantProps(
  client: ApiClient,
  user: User,
  vivarium: Vivarium,
  inhabitant: { id: string },
  qs: Record<string, string | number> = {}
) {
  const response = await client
    .get(populationUrl(vivarium, inhabitant))
    .qs(qs)
    .withInertia()
    .loginAs(user)
  response.assertStatus(200)
  return response.inertiaProps as unknown as {
    inhabitant: InhabitantProps
    entries: PopulationEntryProps[]
    summary: Record<string, number | string | null> | null
    evolution: {
      occurredAt: string
      count: number
      movement: string
      difference: number | null
    }[]
    pagination: { currentPage: number; lastPage: number; total: number }
    canDelete: boolean
  }
}

/**
 * Text of each element of the page rendered by the server (SSR) that
 * has the data attribute, from the top of the page.
 */
export function renderedItems(response: ApiResponse, attribute: string, tag = 'li') {
  return [
    ...renderedPage(response).matchAll(
      new RegExp(`<${tag}[^>]*\\s${attribute}[^>]*>([\\s\\S]*?)</${tag}>`, 'g')
    ),
  ].map(([, item]) => textOf(item))
}
