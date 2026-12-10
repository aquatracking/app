import { Writable } from 'node:stream'
import { randomUUID } from 'node:crypto'
import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import { events } from '#generated/events'
import type { ApiClient } from '@japa/api-client'
import type { HttpContext } from '@adonisjs/core/http'
import emitter from '@adonisjs/core/services/emitter'
import transmit from '@adonisjs/transmit/services/main'
import type { IncomingMessage, ServerResponse } from 'node:http'

/**
 * Business events, signals and streams of Transmit, for the tests of
 * docs/features/16-live-updates.md.
 */

const BUSINESS_EVENTS = new Set<unknown>(Object.values(events))

/**
 * Fakes the events: none reaches its listeners. Restored by the returned
 * function.
 */
export function fakeEvents() {
  const buffer = emitter.fake()
  return {
    /**
     * The business events emitted since, as "<event> <vivarium name>", in
     * order: the other events of the application are left out.
     */
    emitted() {
      return buffer
        .all()
        .filter(({ event }) => BUSINESS_EVENTS.has(event))
        .map(
          ({ event, data }) =>
            `${(event as { name: string }).name} ${(data as { vivarium: Vivarium }).vivarium.name}`
        )
    },
    flush: () => buffer.flush(),
  }
}

export function restoreEvents() {
  emitter.restore()
}

export interface Broadcast {
  channel: string
  payload: unknown
}

/**
 * Records the broadcasts of Transmit until the returned function "stop"
 * is called.
 */
export function recordBroadcasts() {
  const broadcasts: Broadcast[] = []
  const stop = transmit.on('broadcast', (broadcast) => {
    broadcasts.push(broadcast as Broadcast)
  })
  return { broadcasts, stop }
}

/**
 * Lets the asynchronous listeners of Transmit run.
 */
export function settle() {
  return new Promise((resolve) => setImmediate(resolve))
}

/**
 * A stream of Transmit open on a fake response, as a tab holds one: a
 * subscription is refused without it. The messages written on it are
 * kept, as their "data:" lines.
 */
export function openStream() {
  const uid = randomUUID()
  const written: string[] = []
  const response = new Writable({
    write(chunk, _encoding, callback) {
      written.push(String(chunk))
      callback()
    },
  })
  transmit.createStream({
    uid,
    context: {} as HttpContext,
    request: undefined as unknown as IncomingMessage,
    response: response as unknown as ServerResponse,
    injectResponseHeaders: {},
  })
  return {
    uid,
    messages: () =>
      written
        .join('')
        .split('\n')
        .filter((line) => line.startsWith('data: '))
        .map((line) => JSON.parse(line.slice('data: '.length))),
    close: () => response.destroy(),
  }
}

/**
 * A subscription (or an unsubscription) of a stream to a channel, as the
 * client of Transmit sends it, with the CSRF token unless told not to.
 */
export function sendSubscription(
  client: ApiClient,
  user: User | null,
  body: { uid: string; channel: string },
  options: { action?: 'subscribe' | 'unsubscribe'; csrf?: boolean } = {}
) {
  const request = client
    .post(`/__transmit/${options.action ?? 'subscribe'}`)
    .json(body)
    .redirects(0)
  if (options.csrf !== false) request.withCsrfToken()
  return user ? request.loginAs(user) : request
}
