import {
  computed,
  inject,
  type InjectionKey,
  onMounted,
  provide,
  type Ref,
  ref,
  shallowReactive,
  watch,
} from 'vue'
import type { Data } from '@generated/data'
import { router, usePage } from '@inertiajs/vue3'
import type { InhabitantOption } from '~/composables/use_population'

/**
 * The data of the windows that write in a vivarium, the same optional
 * props on every page that opens one (app/helpers/window_props.ts).
 */
export interface WindowData {
  readingFields: Data.MeasureTypeDefinition[]
  logCategories: Data.LogCategory[]
  doseUnits: string[]
  recurrenceOptions: {
    frequencies: string[]
    maxIntervals: Record<string, number>
    monthWeeks: number[]
    weekdays: number[]
  }
  recurringTaskOptions: Data.RecurringTask.Variants['forOption'][]
  plannedEntryOptions: Data.PlannedEntry.Variants['forOption'][]
  inhabitantOptions: InhabitantOption[]
  productSuggestions: Data.LogProductSuggestion[]
  taskSuggestions: string[]
}
type Suggestions = 'productSuggestions' | 'taskSuggestions'

const NEEDED = [
  'readingFields',
  'logCategories',
  'doseUnits',
  'recurrenceOptions',
  'recurringTaskOptions',
  'plannedEntryOptions',
  'inhabitantOptions',
] as const satisfies (keyof WindowData)[]
const NAMES: (keyof WindowData)[] = [...NEEDED, 'productSuggestions', 'taskSuggestions']

/**
 * Why the data could not be loaded: no network, or an error of the server.
 */
export type WindowFailure = 'network' | 'server'

interface WindowSource {
  data: Partial<WindowData>
  ready: Ref<boolean>
  failure: Ref<WindowFailure | null>
  load: () => void
  /**
   * Loads the suggestions, once their category is chosen. Without
   * network, the fields stay free ones.
   */
  request: (names: Suggestions[]) => void
}
const windowKey: InjectionKey<WindowSource> = Symbol('window data')

/**
 * Loads the data of a window when it opens
 * (docs/features/19-interface-redesign.md, "Fenêtre Ajouter"), and gives
 * it to the fields of its form ("useWindowData").
 *
 * A refused form sends the page again without them: what the window
 * received is kept, so that the form stays in place, and read again.
 *
 * @param vivariumId The vivarium the open window writes in, null when it
 * is closed or none is chosen yet.
 */
export function provideWindowData(vivariumId: () => string | null) {
  const page = usePage<Partial<WindowData> & { windowVivariumId?: string | null }>()
  const data = shallowReactive<Partial<WindowData>>({})
  const wanted = new Set<keyof WindowData>(NEEDED)
  const failure = ref<WindowFailure | null>(null)
  const ready = computed(() => NEEDED.every((name) => data[name] !== undefined))

  function receive() {
    const id = vivariumId()
    if (id === null || page.props.windowVivariumId !== id) return
    for (const name of NAMES) {
      if (page.props[name] !== undefined) Object.assign(data, { [name]: page.props[name] })
    }
  }

  function load() {
    const id = vivariumId()
    if (id === null) return
    /**
     * On the global agenda, the props may be those of another vivarium:
     * all of them are read again, so that they never mix.
     */
    const current = page.props.windowVivariumId === id
    const only = NAMES.filter((name) =>
      current
        ? wanted.has(name) && page.props[name] === undefined
        : wanted.has(name) || page.props[name] !== undefined
    )
    if (only.length === 0) return
    failure.value = null
    router.reload({
      only: ['windowVivariumId', ...only],
      data: { vivarium: id },
      preserveUrl: true,
      preserveErrors: true,
      onNetworkError: () => {
        failure.value = 'network'
        return false
      },
      /**
       * The other errors, such as an access lost meanwhile, show their page.
       */
      onHttpException: ({ status }) => {
        if (status < 500) return
        failure.value = 'server'
        return false
      },
    })
  }

  function request(names: Suggestions[]) {
    for (const name of names) wanted.add(name)
    load()
  }

  let mounted = false
  watch(
    vivariumId,
    () => {
      for (const name of NAMES) delete data[name]
      wanted.clear()
      for (const name of NEEDED) wanted.add(name)
      receive()
      if (mounted) load()
    },
    { immediate: true }
  )
  watch(
    () => page.props,
    (props) => {
      receive()
      const refused = Object.keys(props.errors ?? {}).length > 0
      if (refused && props.windowVivariumId === undefined) load()
    }
  )
  onMounted(() => {
    mounted = true
    load()
  })

  const source = { data, ready, failure, load, request }
  provide(windowKey, source)
  return source
}

/**
 * The data of the window that holds the field.
 */
export function useWindowData() {
  return inject(windowKey)!
}
