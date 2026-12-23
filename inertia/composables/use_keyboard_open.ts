import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * Height the screen loses when an on-screen keyboard opens, more than
 * that of the bars of a browser that hide.
 */
const KEYBOARD_HEIGHT = 150

/**
 * Whether the on-screen keyboard is open: no event says so, but the part
 * of the page it leaves visible is much smaller than the largest one seen
 * at this width. False until the page is mounted.
 */
export function useKeyboardOpen() {
  const open = ref(false)
  let width = 0
  let largest = 0

  function measure() {
    const viewport = window.visualViewport
    if (!viewport) return
    // Zooming in shrinks the visible part too
    const height = viewport.height * viewport.scale
    if (window.innerWidth !== width) {
      width = window.innerWidth
      largest = 0
    }
    largest = Math.max(largest, height)
    open.value = largest - height > KEYBOARD_HEIGHT
  }

  onMounted(() => {
    measure()
    window.visualViewport?.addEventListener('resize', measure)
  })
  onBeforeUnmount(() => window.visualViewport?.removeEventListener('resize', measure))

  return open
}
