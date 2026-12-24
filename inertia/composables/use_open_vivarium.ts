import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'

/**
 * The vivarium of the page, on every page of a vivarium, null elsewhere.
 */
export function useOpenVivarium() {
  const page = usePage()
  return computed(() => {
    const props = page.props as { vivarium?: Data.Vivarium.Variants['forViewer'] }
    return page.component !== 'vivariums/create' && props.vivarium?.id ? props.vivarium : null
  })
}
