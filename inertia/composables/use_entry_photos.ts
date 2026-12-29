import type { Data } from '@generated/data'
import { useRouter } from '@adonisjs/inertia/vue'
import { router as inertia, usePage } from '@inertiajs/vue3'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { openedPhoto, photoUrl } from '#helpers/entry_photos'
import { returnQs, type WindowReturn } from '~/composables/use_window_return'

/**
 * What the full screen leaves to the page it was opened from: a step back
 * in the history gives that page as it was left. Written in the browser
 * only, and read by the next page with entries shown.
 */
interface Left {
  url: string
  entryId: string
  photoId: string
  /** Something was done: the page is reloaded. */
  changed: boolean
}
let left: Left | null = null

const OPENED_FROM = 'entry-photos:opened-from'

/**
 * The photos of the entries of a page in full screen, over it
 * (docs/features/23-log-photos.md, "Plein écran depuis une entrée"). The
 * page already has them: opening one, or going to the next, only changes
 * the address. It has its own step in the history, replaced from a photo to
 * another; closing it is a step back when the page opened it.
 */
export function useEntryPhotos({
  vivariumId,
  entries,
  returnTo,
}: {
  vivariumId: string
  entries: () => Pick<Data.LogEntry, 'id' | 'photos'>[]
  returnTo: () => Extract<WindowReturn, { from: 'activity' | 'inhabitant' }>
}) {
  const page = usePage()
  const router = useRouter()

  const opened = computed(() => openedPhoto(page.url, entries()))
  /** The address of the page that opened the full screen, one step back. */
  const openedFrom = ref<string | null>(null)
  let changed = false
  /**
   * The photo last in full screen: when the page goes, the address is
   * already that of the next one.
   */
  let last = opened.value
  watch(opened, (now) => (last = now), { flush: 'post' })
  /** Whether an action is on its way. */
  let busy = false

  const photoReturnQs = computed(() =>
    returnQs({ ...returnTo(), ...(opened.value && { photo: opened.value.photo.id }) })
  )

  /** Written again after each visit, which starts from an empty state. */
  function keepOrigin() {
    if (openedFrom.value) inertia.remember(openedFrom.value, OPENED_FROM)
  }

  /**
   * The thumbnail of the photo, or the one that stands for the rest of its
   * entry, then the entry, then the title. The page stays where it is.
   */
  function focusPhoto(entryId: string, photoId: string) {
    const find = (selector: string) => document.querySelector<HTMLElement>(selector)
    const target =
      find(`[data-entry-photo="${photoId}"]`) ??
      find(`[data-entry-photos="${entryId}"] > :last-child`) ??
      find(`[data-entry="${entryId}"]`) ??
      find('h1')
    if (!target) return
    if (!target.matches('a')) target.tabIndex = -1
    target.focus({ preventScroll: true })
  }

  function open(id: string) {
    const from = photoUrl(page.url, null)
    changed = false
    inertia.push({
      url: photoUrl(page.url, id),
      preserveState: true,
      preserveScroll: true,
      onFinish: () => {
        openedFrom.value = from
        keepOrigin()
      },
    })
  }

  function show(id: string) {
    if (busy) return
    inertia.replace({
      url: photoUrl(page.url, id),
      preserveState: true,
      preserveScroll: true,
      onFinish: keepOrigin,
    })
  }

  function leave(entryId: string, photoId: string) {
    if (openedFrom.value) {
      left = { url: openedFrom.value, entryId, photoId, changed }
      window.history.back()
      return
    }
    inertia.replace({
      url: photoUrl(page.url, null),
      preserveState: true,
      preserveScroll: true,
      // The notification of a deletion is not shown yet
      preserveFlash: true,
      onFinish: () => nextTick(() => focusPhoto(entryId, photoId)),
    })
  }

  function close() {
    if (opened.value) leave(opened.value.entryId, opened.value.photo.id)
  }

  /**
   * The visit of an action, which comes back to this page. Deleted, or no
   * longer there, the photo leaves the full screen.
   */
  function action() {
    const { entryId, photo } = opened.value!
    return {
      replace: true,
      preserveState: true,
      preserveScroll: true,
      onStart: () => {
        busy = true
      },
      onFinish: () => {
        busy = false
      },
      onSuccess: async () => {
        onEdited()
        await nextTick()
        if (!opened.value) leave(entryId, photo.id)
      },
    }
  }

  const route = () => ({
    routeParams: { id: vivariumId, photoId: opened.value!.photo.id },
    qs: photoReturnQs.value,
  })

  function setInGallery(inGallery: boolean) {
    if (busy || !opened.value) return
    router.put({ route: 'photo_galleries.update', ...route() }, { inGallery }, action())
  }

  function remove() {
    if (busy || !opened.value) return
    router.delete({ route: 'photos.destroy', ...route() }, action())
  }

  /** After a visit that changed the photo in full screen. */
  function onEdited() {
    changed = true
    keepOrigin()
  }

  onMounted(() => {
    const found = left
    left = null
    if (opened.value) {
      openedFrom.value = (inertia.restore(OPENED_FROM) as string | undefined) ?? null
      return
    }
    if (found?.url !== photoUrl(page.url, null)) return

    const { entryId, photoId } = found
    focusPhoto(entryId, photoId)
    if (!found.changed) return
    inertia.reload({
      // Its thumbnail may be gone with the photo
      onFinish: () =>
        nextTick(() => {
          if (document.activeElement === document.body) focusPhoto(entryId, photoId)
        }),
    })
  })

  /**
   * A step back of the browser shows the page again, in a new component.
   */
  onBeforeUnmount(() => {
    if (!last || !openedFrom.value) return
    const { entryId, photo } = last
    left = { url: openedFrom.value, entryId, photoId: photo.id, changed }
  })

  return { opened, photoReturnQs, open, show, close, setInGallery, remove, onEdited }
}
