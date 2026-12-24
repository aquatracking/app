import { router } from '@inertiajs/vue3'

/**
 * Removes a parameter of the URL once it is read, so that a reload, or
 * going back, does not apply it again. Through Inertia: with
 * "history.replaceState" alone, it would put the parameter back with the
 * next data it loads, that of a window for instance.
 */
export function removeQueryParam(name: string) {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(name)) return
  url.searchParams.delete(name)
  router.replace({
    url: url.pathname + url.search + url.hash,
    preserveState: true,
    preserveScroll: true,
    preserveFlash: true,
  })
}
