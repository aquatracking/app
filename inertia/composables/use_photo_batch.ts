import { useEventListener } from '@vueuse/core'
import { computed, onBeforeUnmount, type Ref, ref } from 'vue'
import {
  type BatchOptions,
  type BatchPhoto,
  type BatchProgress,
  sendablePhotos,
  sendBatch,
} from '#helpers/photo_batch'
import { useI18n } from '~/composables/use_i18n'

/**
 * A window that sends its photos one by one (docs/features/22-gallery.md,
 * docs/features/23-log-photos.md): what leaves, how far it is, why it
 * stopped, and the rules to leave it meanwhile. The photos sent are taken
 * off the list.
 */
export function usePhotoBatch<Photo extends BatchPhoto>(
  photos: Ref<Photo[]>,
  { send: sendOne, correctable }: Pick<BatchOptions<Photo>, 'send' | 'correctable'>
) {
  const { t } = useI18n()

  const isOpen = ref(false)
  /** The photos added since the window opened. */
  const addedCount = ref(0)
  /** Whether "Try again" takes the place of "Send". */
  const attempted = ref(false)
  /** Why the batch stopped, if it did. */
  const stopReason = ref<string | null>(null)
  const batch = ref<BatchProgress | null>(null)
  const confirmingStop = ref(false)
  let sending: AbortController | null = null

  const sendable = computed(() => sendablePhotos(photos.value))

  function start() {
    addedCount.value = 0
    attempted.value = false
    stopReason.value = null
    isOpen.value = true
  }

  /**
   * Null when photos are already leaving. Stopped by the user, the photo on
   * its way may have been saved.
   */
  async function send() {
    if (sending) return null
    const { signal } = (sending = new AbortController())
    attempted.value = true
    stopReason.value = null

    const { added, stopReason: reason } = await sendBatch(photos.value, {
      send: sendOne,
      signal,
      correctable,
      onProgress: (progress) => (batch.value = progress),
      messages: {
        tooLarge: t('photos.upload.too_large'),
        server: t('photos.upload_errors.server'),
        network: t('photos.upload_errors.network'),
      },
    })

    sending = null
    batch.value = null
    confirmingStop.value = false
    stopReason.value = reason
    addedCount.value += added
    photos.value = photos.value.filter(({ status }) => status !== 'added')
    return { added, aborted: signal.aborted }
  }

  const stop = () => sending?.abort()

  /**
   * Closing the window while photos leave is confirmed first.
   */
  const open = computed({
    get: () => isOpen.value,
    set: (value) => {
      if (!value && batch.value) confirmingStop.value = true
      else isOpen.value = value
    },
  })

  useEventListener('beforeunload', (event) => {
    if (batch.value) event.preventDefault()
  })
  onBeforeUnmount(stop)

  return {
    open,
    addedCount,
    attempted,
    stopReason,
    batch,
    confirmingStop,
    sendable,
    start,
    send,
    stop,
  }
}
