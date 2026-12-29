import { usePage } from '@inertiajs/vue3'
import { onBeforeUnmount, onMounted, ref } from 'vue'

const HIGHLIGHT_MS = 2000

/**
 * The entry a link leads to ("#entry-<id>",
 * docs/features/23-log-photos.md): it gets focus, and its id is returned
 * for a moment, to highlight it. Inertia and the browser scroll to it. An
 * entry that is not on the page is ignored.
 */
export function useEntryAnchor() {
  const page = usePage()
  const highlighted = ref<string | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined

  onMounted(() => {
    // The address of a first page comes from the server, without anchor
    const anchor = page.url.split('#')[1] ?? window.location.hash.slice(1)
    if (!anchor.startsWith('entry-')) return
    // Back from the full screen, its thumbnail already has focus
    if (document.activeElement?.closest('[data-entry]')) return
    const entry = document.getElementById(anchor)
    if (!entry) return

    entry.focus({ preventScroll: true })
    highlighted.value = anchor.slice('entry-'.length)
    timer = setTimeout(() => (highlighted.value = null), HIGHLIGHT_MS)
  })
  onBeforeUnmount(() => clearTimeout(timer))

  return highlighted
}
