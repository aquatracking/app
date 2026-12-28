import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { sectionOf, settingsTabOf, type SettingsTab } from '#helpers/navigation'

/**
 * The page a window goes back to after saving
 * (docs/features/19-interface-redesign.md, "Routes et pages"), as
 * app/helpers/window_return.ts reads it.
 */
export type WindowReturn =
  | { from: 'dashboard' | 'population' | 'agenda' }
  | { from: 'chart'; chart: string; range: string }
  | { from: 'todo'; tab?: string }
  | { from: 'activity'; activity: string; photo?: string }
  | { from: 'photos'; tab?: string; photo?: string }
  | { from: 'inhabitant'; inhabitant: string; page?: number; photo?: string }
  | { from: 'settings'; tab: SettingsTab }

/**
 * The query string that carries it to the server, without what is
 * already the default.
 */
export function returnQs(returnTo: WindowReturn): Record<string, string | number> {
  if (returnTo.from === 'todo') {
    const { tab } = returnTo
    return tab && tab !== 'agenda' ? { from: 'todo', tab } : { from: 'todo' }
  }
  if (returnTo.from === 'photos') {
    const { from, tab, photo } = returnTo
    return { from, ...(tab === 'hidden' && { tab }), ...(photo && { photo }) }
  }
  if (returnTo.from === 'inhabitant') {
    const { from, inhabitant, page = 1, photo } = returnTo
    return { from, inhabitant, ...(page > 1 && { page }), ...(photo && { photo }) }
  }
  return { ...returnTo }
}

/**
 * The page shown, for the "Add" window that the layout opens on every
 * page of a vivarium.
 */
export function usePageReturn() {
  const page = usePage()
  return computed<WindowReturn>(() => {
    const props = page.props as unknown as {
      tab: string
      activity: string
      measureType: { code: string }
      series: { range: string }
      inhabitant: { id: string }
      pagination: { currentPage: number }
    }
    if (page.component === 'charts/show') {
      return { from: 'chart', chart: props.measureType.code, range: props.series.range }
    }
    if (page.component === 'inhabitants/show') {
      return {
        from: 'inhabitant',
        inhabitant: props.inhabitant.id,
        page: props.pagination.currentPage,
      }
    }
    const settings = settingsTabOf(page.component)
    if (settings) return { from: 'settings', tab: settings }
    switch (sectionOf(page.component)) {
      case 'todo':
        return { from: 'todo', tab: props.tab }
      case 'activity':
        return { from: 'activity', activity: props.activity }
      case 'population':
        return { from: 'population' }
      case 'photos':
        return { from: 'photos', tab: props.tab }
      default:
        return { from: 'dashboard' }
    }
  })
}
