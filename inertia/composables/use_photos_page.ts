import type { Page } from '@inertiajs/core'
import type { Data } from '@generated/data'
import { useRouter } from '@adonisjs/inertia/vue'
import { router as inertia, usePage } from '@inertiajs/vue3'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

type Tab = 'gallery' | 'hidden'

interface PhotosPage {
  vivarium: Pick<Data.Vivarium, 'id'>
  tab: Tab
  photos: { data: Data.Photo[] }
  photo: Data.Photo | null
}

/**
 * What a visit reloads: the photo in full screen, what an action on it
 * changes beside the grid, or the grid.
 */
const VIVARIUM_PROPS = ['vivarium', 'hasHidden', 'coverHint']
export const PHOTO_PROPS = ['tab', 'photo', 'neighbours']
export const ACTION_PROPS = [...VIVARIUM_PROPS, ...PHOTO_PROPS]

/**
 * What the full screen changed, for the grid it was opened from: a step
 * back in the history gives that page as it was left. Written in the
 * browser only, and read by the next page of the photos shown.
 */
interface Changes {
  vivariumId: string
  /** The photos edited, or null once gone from their tab. */
  photos: Map<string, Data.Photo | null>
  /** Something was done: what is beside the grid is reloaded. */
  changed: boolean
  /** A date changed: the grid is reloaded from its start. */
  restart: boolean
  /** The photo last shown, that gets focus. */
  focus: string | null
}
let left: Changes | null = null

const OPENED_FROM_GRID = 'photos:opened-from-grid'

/**
 * Navigation between the grid of the photos and the full screen
 * (docs/features/22-gallery.md, "Plein écran").
 *
 * The full screen has its own address and its own step in the history,
 * replaced from a photo to another. The batches already loaded stay below
 * it. Closing it is a step back when the grid opened it, which gives the
 * grid at the same place, or a visit to the start of the tab.
 */
export function usePhotosPage(props: PhotosPage) {
  const page = usePage()
  const router = useRouter()
  const openedFromGrid = ref(false)
  /** Whether a visit is on its way: another one would start from the same photo. */
  let busy = false

  const route = { route: 'photos.index', routeParams: { id: props.vivarium.id } } as const
  const tabQs = () => (props.tab === 'hidden' ? { tab: props.tab } : {})
  const photoQs = (id: string) => ({ ...tabQs(), photo: id })

  /**
   * The tab of the batches shown, and the key of InfiniteScroll: it is
   * mounted again when they start over, as it keeps its own place. Only
   * the first batch has no cursor.
   */
  let gridTab = props.tab
  const gridKey = ref(0)
  watch(
    () => page.scrollProps?.photos,
    (now, before) => {
      if (now === before || !now || now.currentPage !== null) return
      gridTab = (page.props as unknown as PhotosPage).tab
      gridKey.value++
    }
  )

  function changes() {
    if (left?.vivariumId !== props.vivarium.id) {
      left = {
        vivariumId: props.vivarium.id,
        photos: new Map(),
        changed: false,
        restart: false,
        focus: null,
      }
    }
    return left
  }

  /**
   * Reloads the grid from its start, the photo in full screen staying open.
   */
  function reloadGrid({ toTop = false } = {}) {
    inertia.reload({
      only: [...VIVARIUM_PROPS, 'photos'],
      reset: ['photos'],
      onSuccess: () => {
        if (toTop) window.scrollTo({ top: 0 })
      },
    })
  }

  /**
   * Replaces photos of the batches loaded, or takes them away, without
   * moving the others. "then" runs once they are shown.
   */
  function applyToGrid(photos: Changes['photos'], then = () => {}) {
    inertia.replace({
      preserveScroll: true,
      preserveState: true,
      // The notification of the action is not shown yet
      preserveFlash: true,
      props: (current) => {
        const grid = current.photos as PhotosPage['photos']
        const data = grid.data.flatMap((photo) => {
          const now = photos.has(photo.id) ? photos.get(photo.id) : photo
          return now ? [now] : []
        })
        return { ...current, photos: { ...grid, data } }
      },
      onFinish: () =>
        nextTick(() => {
          if (props.photos.data.length === 0 && page.scrollProps?.photos?.nextPage) reloadGrid()
          then()
        }),
    })
  }

  /**
   * Gives focus to a photo of the grid, or to the title of the page when
   * it is not loaded. The page stays where it is.
   */
  function focusGrid(id: string | null) {
    nextTick(() => {
      const photo = id && document.querySelector<HTMLElement>(`[data-photo="${id}"]`)
      const target = photo || document.querySelector<HTMLElement>('h1')
      if (!target) return
      if (target !== photo) target.tabIndex = -1
      target.focus({ preventScroll: true })
    })
  }

  function setOpenedFromGrid(value: boolean) {
    openedFromGrid.value = value
    inertia.remember(value, OPENED_FROM_GRID)
  }

  /**
   * The photo asked for is not in full screen: gone from its tab, or no
   * longer there. The grid is shown without it.
   */
  function closeWithout(id: string) {
    const gone = new Map([[id, null]])
    if (!openedFromGrid.value) {
      applyToGrid(gone, () => focusGrid(null))
      return
    }
    const { photos } = changes()
    photos.set(id, null)
    changes().changed = true
    applyToGrid(gone, () => window.history.back())
  }

  const shown = (response: Page) => {
    const { photo, tab } = response.props as unknown as PhotosPage
    return response.component === page.component ? { photo, tab } : null
  }

  /**
   * After the visit of a link of the grid.
   */
  function onOpened(id: string, response: Page) {
    const result = shown(response)
    if (!result) return
    if (!result.photo) {
      applyToGrid(new Map([[id, null]]), () => focusGrid(null))
      return
    }
    // Moved to the other tab since the grid was loaded: its tab is shown, and stays
    setOpenedFromGrid(result.tab === gridTab)
    if (result.tab !== gridTab) reloadGrid()
  }

  function showPhoto(id: string) {
    if (busy) return
    router.visit(
      { ...route, qs: photoQs(id) },
      {
        only: PHOTO_PROPS,
        replace: true,
        preserveState: true,
        preserveScroll: true,
        onStart: () => (busy = true),
        onFinish: () => (busy = false),
        onSuccess: (response) => {
          const result = shown(response)
          if (!result) return
          if (!result.photo) {
            closeWithout(id)
            return
          }
          setOpenedFromGrid(openedFromGrid.value && result.tab === gridTab)
          if (result.tab !== gridTab) reloadGrid()
        },
      }
    )
  }

  function close() {
    if (openedFromGrid.value) {
      window.history.back()
      return
    }
    changes().focus = props.photo?.id ?? null
    router.visit({ ...route, qs: tabQs() }, { replace: true })
  }

  /**
   * The visit of an action after which the photo leaves its tab. Refused,
   * the photo stays open.
   */
  function leaving(id: string) {
    return {
      only: ACTION_PROPS,
      replace: true,
      preserveState: true,
      preserveScroll: true,
      onStart: () => {
        busy = true
      },
      onFinish: () => {
        busy = false
      },
      onSuccess: (response: Page) => {
        const result = shown(response)
        if (result && !result.photo) closeWithout(id)
      },
    }
  }

  function setInGallery(photo: Data.Photo, inGallery: boolean) {
    if (busy) return
    router.put(
      {
        route: 'photo_galleries.update',
        routeParams: { id: props.vivarium.id, photoId: photo.id },
      },
      { inGallery },
      leaving(photo.id)
    )
  }

  function remove(photo: Data.Photo) {
    if (busy) return
    router.delete(
      { route: 'photos.destroy', routeParams: { id: props.vivarium.id, photoId: photo.id } },
      leaving(photo.id)
    )
  }

  /**
   * After the edition of the photo in full screen. With another date, the
   * visit has already reloaded the grid below.
   */
  function onEdited(photo: Data.Photo, { dateChanged }: { dateChanged: boolean }) {
    const edited = new Map([[photo.id, photo]])
    if (!dateChanged) applyToGrid(edited)
    if (openedFromGrid.value) {
      changes().photos.set(photo.id, photo)
      if (dateChanged) changes().restart = true
    }
  }

  /**
   * After a choice of cover, or the way back to the drawing.
   */
  function onCoverChanged() {
    if (openedFromGrid.value) changes().changed = true
  }

  onMounted(() => {
    const found = left
    left = null
    if (props.photo) {
      openedFromGrid.value = inertia.restore(OPENED_FROM_GRID) === true
      return
    }
    if (found?.vivariumId !== props.vivarium.id) return

    if (found.restart) {
      reloadGrid({ toTop: true })
    } else {
      if (found.photos.size > 0) applyToGrid(found.photos)
      if (found.changed) inertia.reload({ only: VIVARIUM_PROPS })
    }
    focusGrid(found.focus)
  })

  /**
   * A step back, from the browser or not, shows the grid in a new page.
   */
  onBeforeUnmount(() => {
    if (openedFromGrid.value) changes().focus = props.photo?.id ?? null
  })

  return {
    gridKey,
    photoQs,
    onOpened,
    showPhoto,
    close,
    setInGallery,
    remove,
    onEdited,
    onCoverChanged,
    reloadGrid,
  }
}
