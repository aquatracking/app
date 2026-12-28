import { nextTick } from 'vue'

/**
 * The element that has focus, or, from a menu, whose item is gone once it
 * is chosen, the button of the menu, that labels it.
 */
function focusedElement() {
  const active = document.activeElement
  const menu = active?.closest('[role="menu"]')
  const element = menu
    ? document.getElementById(menu.getAttribute('aria-labelledby') ?? '')
    : active
  return element instanceof HTMLElement && element !== document.body ? element : null
}

/**
 * The buttons that act on a line, not the one that unfolds its texts.
 */
const ACTION = 'button:not([data-more])'

function actionRows() {
  return [...document.querySelectorAll<HTMLElement>('[data-row-key]')]
}

/**
 * The place of a line of what is to do (AgendaRow) among the ones that
 * have an action: the function returned finds what takes focus when the
 * line is gone from it, once its task done, dropped, deleted or its
 * parameter measured (docs/ui.md, "Focus").
 */
function placeOf(opener: HTMLElement) {
  const row = opener.closest<HTMLElement>('[data-row-key]')
  if (!row) return null

  const keys = actionRows().map((element) => element.dataset.rowKey)
  const index = keys.indexOf(row.dataset.rowKey)
  const fromMenu = !opener.matches('[data-done], [data-reading]')

  return () => {
    const rows = actionRows()
    const find = (key?: string) => rows.find((element) => element.dataset.rowKey === key)

    // The line is still there, in a new element: at the same place, or
    // wherever its new date puts it when it was edited. A task done that
    // comes back on another day has left its place to the next line.
    const same = find(keys[index])
    if (same && (fromMenu || rows.indexOf(same) === index)) {
      const buttons = same.querySelectorAll<HTMLElement>(ACTION)
      return buttons[fromMenu ? buttons.length - 1 : 0]
    }

    const others = [...keys.slice(index + 1), ...keys.slice(0, index).reverse()]
    for (const key of others) {
      const action = find(key)?.querySelector<HTMLElement>(ACTION)
      if (action) return action
    }

    const title =
      document.querySelector<HTMLElement>('[data-rows-title]') ??
      document.querySelector<HTMLElement>('h1')
    if (title) title.tabIndex = -1
    return title
  }
}

/**
 * Where focus goes when a window closes: to what had it when the window
 * opened ("remember"), or, when a line of what is to do is gone with it,
 * to the line that takes its place. "restore" handles the
 * "close-auto-focus" event of the window; what was rendered with its
 * closing is awaited, as the lines may be replaced in the same update.
 */
export function useReturnFocus() {
  let opener: HTMLElement | null = null
  let place: ReturnType<typeof placeOf> = null

  function remember() {
    opener = focusedElement()
    place = opener && placeOf(opener)
  }

  function restore(event: Event) {
    // Unless something else took focus meanwhile, other than a confirmation
    // that closes with the window
    const active = document.activeElement
    const moved =
      active !== document.body &&
      !(event.target as HTMLElement).contains(active) &&
      !active?.closest('[role="alertdialog"][data-state="closed"]')
    if (moved || (!opener?.isConnected && !place)) return
    event.preventDefault()
    nextTick(() => {
      const target = opener?.isConnected ? opener : place?.()
      target?.focus()
    })
  }

  return { remember, restore }
}
