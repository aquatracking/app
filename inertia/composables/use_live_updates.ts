import { onMounted, onUnmounted } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import type { RequestPayload } from '@inertiajs/core'
import { Transmit } from '@adonisjs/transmit-client'

/**
 * Subject of a change of a vivarium, and the signal the server sends on
 * the channel of the user (docs/features/16-live-updates.md).
 */
export type LiveTopic = 'measures' | 'log' | 'routine'
const LIVE_TOPICS: LiveTopic[] = ['measures', 'log', 'routine']

interface Signal {
  vivariumId: string
  topic: LiveTopic
}

interface Listener {
  signal: (signal: Signal) => void
  /**
   * The stream was opened again after a cut or a hidden tab: the signals
   * of the meantime are lost, everything followed is reloaded.
   */
  resync: () => void
}

/**
 * Wait before the reload that groups the signals.
 */
const GROUPING_MS = 2000

/**
 * Wait before opening the stream again after a cut, doubled at each
 * failure.
 */
const FIRST_RETRY_MS = 1000
const MAX_RETRY_MS = 60_000

/**
 * One stream per tab, shared by the page that follows it: opened while a
 * page listens and the tab is visible, on the channel of the signed-in
 * user only.
 */
const listeners = new Set<Listener>()
let client: Transmit | null = null
let clientUserId: string | null = null
let userId: string | null = null
let retryDelay = FIRST_RETRY_MS
let retryTimer: ReturnType<typeof setTimeout> | undefined
let closeTimer: ReturnType<typeof setTimeout> | undefined
/**
 * Whether the next confirmed subscription follows a cut or a hidden tab,
 * and calls for a reload.
 */
let resyncOnOpen = false
let watchingVisibility = false

function open() {
  if (client || !userId || listeners.size === 0 || document.visibilityState === 'hidden') return
  const opened = new Transmit({
    baseUrl: window.location.origin,
    /**
     * The page opens the stream again itself, with its own delays.
     */
    maxReconnectAttempts: 0,
    onSubscription: () => {
      if (client !== opened) return
      retryDelay = FIRST_RETRY_MS
      if (resyncOnOpen) {
        resyncOnOpen = false
        for (const listener of listeners) listener.resync()
      }
    },
    onSubscribeFailed: () => {
      if (client === opened) cut()
    },
  })
  client = opened
  clientUserId = userId
  const subscription = opened.subscription(`users/${userId}`)
  subscription.onMessage<Signal>((signal) => {
    for (const listener of listeners) listener.signal(signal)
  })
  opened.on('connected', () => {
    if (client === opened) void subscription.create()
  })
  opened.on('disconnected', () => {
    if (client === opened) cut()
  })
}

function close() {
  client?.close()
  client = null
  clientUserId = null
  clearTimeout(retryTimer)
  retryTimer = undefined
}

/**
 * Network, server restart or error of the proxy: opened again after a
 * delay that doubles at each failure, up to a minute.
 */
function cut() {
  close()
  resyncOnOpen = true
  retryTimer = setTimeout(() => {
    retryTimer = undefined
    open()
  }, retryDelay)
  retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS)
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    if (client || retryTimer) resyncOnOpen = true
    close()
  } else {
    open()
  }
}

function listen(listener: Listener, user: string) {
  clearTimeout(closeTimer)
  listeners.add(listener)
  if (!watchingVisibility) {
    document.addEventListener('visibilitychange', onVisibilityChange)
    watchingVisibility = true
  }
  if (clientUserId !== null && clientUserId !== user) close()
  userId = user
  /**
   * A page loaded in a hidden tab reloads once it shows.
   */
  if (document.visibilityState === 'hidden') resyncOnOpen = true
  if (!retryTimer) open()
}

/**
 * The next page mounts right after the previous one unmounts: the
 * stream is closed only when no page follows it any more.
 */
function stopListening(listener: Listener) {
  listeners.delete(listener)
  clearTimeout(closeTimer)
  closeTimer = setTimeout(() => {
    if (listeners.size > 0) return
    close()
    resyncOnOpen = false
  })
}

export interface LiveUpdatesOptions {
  /**
   * The vivarium the page follows; all of them when absent.
   */
  vivariumId?: () => string
  /**
   * False on an archived vivarium: no stream.
   */
  enabled?: () => boolean
  /**
   * The props to reload for the topics received.
   */
  props: (topics: Set<LiveTopic>) => string[]
  /**
   * Query string of the reload (the slices of the agenda shown).
   */
  data?: () => RequestPayload
}

/**
 * Keeps the props of the page up to date with the changes of its
 * vivarium, or of all of them (docs/features/16-live-updates.md, ADR
 * 0014): the signals received are grouped for 2 seconds, then the props
 * of their topics are reloaded by one partial reload, never two at a
 * time. Browser only, once mounted. A reload without network shows no
 * notification: the page stays as it is until the next signal.
 */
export function useLiveUpdates(options: LiveUpdatesOptions) {
  const page = usePage()
  const pending = new Set<LiveTopic>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let reloading = false
  let active = false

  function schedule() {
    if (timer || reloading || pending.size === 0) return
    timer = setTimeout(reload, GROUPING_MS)
  }

  function reload() {
    timer = undefined
    if (reloading || !active) return
    const only = [...new Set(options.props(new Set(pending)))]
    pending.clear()
    if (only.length === 0) return
    reloading = true
    router.reload({
      only,
      data: options.data?.(),
      preserveUrl: true,
      onNetworkError: () => false,
      onFinish: () => {
        reloading = false
        schedule()
      },
    })
  }

  const listener: Listener = {
    signal({ vivariumId, topic }) {
      if (options.vivariumId && vivariumId !== options.vivariumId()) return
      if (!LIVE_TOPICS.includes(topic)) return
      pending.add(topic)
      schedule()
    },
    resync() {
      for (const topic of LIVE_TOPICS) pending.add(topic)
      clearTimeout(timer)
      timer = undefined
      if (reloading) return
      reload()
    },
  }

  onMounted(() => {
    const user = page.props.user
    if (options.enabled?.() === false || !user) return
    active = true
    listen(listener, user.id)
  })

  onUnmounted(() => {
    if (!active) return
    active = false
    clearTimeout(timer)
    stopListening(listener)
  })
}

/**
 * Whether the topics received concern the log or the routine.
 */
function routineChanged(topics: Set<LiveTopic>) {
  return topics.has('log') || topics.has('routine')
}

/**
 * Props of the form of a log entry to reload on a change of the log or of
 * the routine: the options of the "Completes" field, and the suggestions
 * of the log only when the window has already loaded them.
 */
export function logFormLiveProps(
  topics: Set<LiveTopic>,
  props: { productSuggestions?: unknown; taskSuggestions?: unknown }
) {
  if (!routineChanged(topics)) return []
  return [
    'recurringTaskOptions',
    'plannedEntryOptions',
    ...(props.productSuggestions !== undefined ? ['productSuggestions'] : []),
    ...(props.taskSuggestions !== undefined ? ['taskSuggestions'] : []),
  ]
}

/**
 * Days of a slice of the agenda, as the server cuts them.
 */
const SLICE_DAYS = 28

/**
 * The number of slices of the agenda shown, read again at once by a live
 * update ("?slices=N", docs/features/16-live-updates.md): the index of
 * the next one, or all of them up to the limit once it is reached.
 */
export function agendaSlicesShown(props: {
  agendaNext: number | null
  today: string
  agendaLimit: string
}) {
  if (props.agendaNext !== null) return props.agendaNext
  const days = (Date.parse(props.agendaLimit) - Date.parse(props.today)) / 86_400_000
  return Math.max(1, Math.ceil(days / SLICE_DAYS))
}
