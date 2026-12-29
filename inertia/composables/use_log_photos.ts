import { type usePage } from '@inertiajs/vue3'
import { inject, type InjectionKey, provide, reactive, type Ref, shallowRef } from 'vue'
import { MAX_LOG_ENTRY_PHOTOS } from '#helpers/entry_photos'
import { type BatchPhoto, sendablePhotos } from '#helpers/photo_batch'
import { useI18n } from '~/composables/use_i18n'
import { wrongFile } from '~/photos/photo_file'
import { filePreview } from '~/photos/photo_preview'

/**
 * The photos of an entry of the log, chosen in its window and sent once it
 * is saved (docs/features/23-log-photos.md).
 */

export interface ChosenPhoto extends BatchPhoto {
  key: number
  file: File
  /** Undefined while the file is read, null when it cannot be. */
  thumbnail: string | null | undefined
}

/**
 * Previews, one photo at a time: a phone has no memory for all of them. The
 * list is read again after each, as photos may have been taken off it.
 */
export function thumbnailReader(photos: () => ChosenPhoto[]) {
  let reading = false

  return async () => {
    if (reading) return
    reading = true
    const next = () => photos().find(({ thumbnail }) => thumbnail === undefined)
    for (let photo = next(); photo; photo = next()) {
      photo.thumbnail = await filePreview(photo.file)
    }
    reading = false
  }
}

/**
 * The photos chosen in the window of an entry, that the window holds: its
 * form is another one after a change of category.
 */
export function useChosenPhotos() {
  const { t } = useI18n()
  const chosen = reactive({
    photos: [] as ChosenPhoto[],
    inGallery: false,
    /** Those of the last choice beyond the photos an entry can have. */
    tooMany: 0,
  })
  const read = thumbnailReader(() => chosen.photos)
  let lastKey = 0

  return {
    chosen,

    /** "attached" is the number of photos the entry already has. */
    add(files: File[], attached: number) {
      const room = Math.max(0, MAX_LOG_ENTRY_PHOTOS - attached - chosen.photos.length)
      chosen.tooMany = Math.max(0, files.length - room)
      for (const file of files.slice(0, room)) {
        const reason = wrongFile(file)
        chosen.photos.push({
          key: ++lastKey,
          file,
          thumbnail: reason ? null : undefined,
          status: 'ready',
          progress: 0,
          blocked: reason && t(reason),
          errors: {},
        })
      }
      void read()
    },

    remove(photo: ChosenPhoto) {
      chosen.photos = chosen.photos.filter(({ key }) => key !== photo.key)
      chosen.tooMany = 0
      if (sendablePhotos(chosen.photos).length === 0) chosen.inGallery = false
    },

    reset() {
      Object.assign(chosen, { photos: [], inGallery: false, tooMany: 0 })
    },
  }
}

export type ChosenPhotos = ReturnType<typeof useChosenPhotos>

/** The photos that wait for an entry to be saved. */
interface Leaving {
  vivariumId: string
  photos: ChosenPhoto[]
  inGallery: boolean
}

/** Without the id of the entry, nothing tells that it is saved. */
export type Departure = Leaving & { logEntryId: string | null }

interface LogPhotos {
  departure: Ref<Departure | null>
  /**
   * What leaves if the entry of the form being sent is saved: a copy, as
   * its window empties itself when it closes. To call with the page that
   * answers this very form, and no other: a refused entry, or one whose
   * answer never came, sends nothing.
   */
  prepare: (vivariumId: string, chosen: ChosenPhotos['chosen']) => (flash: Flash) => void
}
type Flash = ReturnType<typeof usePage>['flash']

const logPhotosKey: InjectionKey<LogPhotos> = Symbol('log photos')

/**
 * Held by the layout, which stays from a page to the next: the page that
 * comes after an entry is saved may not be the one of its form.
 */
export function provideLogPhotos() {
  const departure = shallowRef<Departure | null>(null)

  provide(logPhotosKey, {
    departure,
    prepare(vivariumId, chosen) {
      const leaving: Leaving = {
        vivariumId,
        photos: sendablePhotos(chosen.photos),
        inGallery: chosen.inGallery,
      }
      return ({ logEntryId, notification }) => {
        if (leaving.photos.length === 0) return
        // Refused as a whole ("archived"): the photos are abandoned
        if (!logEntryId && notification?.type === 'error') return
        departure.value = { ...leaving, logEntryId: logEntryId ?? null }
      }
    },
  })
}

export function useLogPhotos() {
  return inject(logPhotosKey)!
}
