import { computed } from 'vue'
import { useMediaQuery, useMounted } from '@vueuse/core'
import { SIDEBAR_MOBILE_BREAKPOINT } from '~/components/ui/sidebar/utils'

/**
 * Whether the screen is a mobile one, for the windows only: below the
 * width from which the sidebar shows, they open from the bottom of the
 * screen (docs/ui.md). False until the page is mounted:
 * the server renders the desktop layout, so the hydration matches.
 */
export function useIsMobile() {
  const query = useMediaQuery(`(max-width: ${SIDEBAR_MOBILE_BREAKPOINT - 1}px)`)
  const mounted = useMounted()
  return computed(() => mounted.value && query.value)
}
