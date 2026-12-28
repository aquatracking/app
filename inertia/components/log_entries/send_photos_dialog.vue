<script setup lang="ts">
import { toast } from 'vue-sonner'
import { router } from '@inertiajs/vue3'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { sendPhoto } from '~/photos/photo_upload'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { DialogFooter } from '~/components/ui/dialog'
import { usePhotoBatch } from '~/composables/use_photo_batch'
import { Alert, AlertDescription } from '~/components/ui/alert'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import PhotoThumbnail from '~/components/photos/photo_thumbnail.vue'
import BatchProgress from '~/components/photos/batch_progress.vue'
import StopSendingDialog from '~/components/photos/stop_sending_dialog.vue'
import {
  type ChosenPhoto,
  type Departure,
  thumbnailReader,
  useLogPhotos,
} from '~/composables/use_log_photos'

/**
 * The window "Sending photos" (docs/features/23-log-photos.md, "Envoi"),
 * over the page that comes after an entry is saved: it sends the photos
 * chosen in its form, one by one, and stays open on those that failed. The
 * layout holds it, as the page may not be the one of the form.
 */
const { t } = useI18n()
const { departure } = useLogPhotos()

const photos = ref<ChosenPhoto[]>([])
/** Kept while the window closes. */
const target = ref<Omit<Departure, 'photos'> | null>(null)
const readThumbnails = thumbnailReader(() => photos.value)

const {
  open,
  addedCount,
  stopReason,
  batch,
  confirmingStop,
  sendable,
  start,
  send: sendPhotos,
  stop,
} = usePhotoBatch(photos, {
  send: ({ file }, options) => {
    const { vivariumId, logEntryId, inGallery } = target.value!
    return sendPhoto(vivariumId, { file, logEntryId: logEntryId!, inGallery }, options)
  },
  correctable: false,
})

const notSent = computed(() => target.value?.logEntryId === null)

watch(departure, (leaving) => {
  if (!leaving) return
  departure.value = null
  const { photos: chosen, ...rest } = leaving
  target.value = rest
  photos.value = chosen
  start()
  if (rest.logEntryId) {
    void readThumbnails()
    void send()
  }
})

async function send() {
  const result = await sendPhotos()
  if (!result) return
  if (photos.value.length === 0 || result.aborted) finish(result.aborted)
}

/**
 * Leaves the photos that failed. The page shows those that left, at the
 * same place; stopped, the one on its way may have been saved.
 */
function finish(aborted = false) {
  open.value = false
  photos.value = []
  if (addedCount.value > 0 || aborted) router.reload()
  if (addedCount.value > 0) {
    toast.success(t('photos.notifications.added', { count: addedCount.value }))
  }
}

function onOpenChange(value: boolean) {
  if (value || batch.value) open.value = value
  else finish()
}

/**
 * The browser going back stops what is being sent, without asking
 * (docs/features/22-gallery.md). The layout stays: nothing else would.
 */
let stopListening: (() => void) | undefined
onMounted(() => {
  stopListening = router.on('navigate', ({ detail }) => {
    if (detail.type !== 'history' || !open.value) return
    if (batch.value) stop()
    else finish()
  })
})
onBeforeUnmount(() => stopListening?.())
</script>

<template>
  <ResponsiveDialog
    :open="open"
    :title="t('log.photos.sending')"
    @update:open="(value) => onOpenChange(value)"
  >
    <form class="flex flex-col gap-4" @submit.prevent="send">
      <p v-if="notSent" role="alert">{{ t('log.photos.not_sent') }}</p>
      <template v-else>
        <Alert v-if="stopReason" variant="destructive">
          <AlertDescription>{{ stopReason }}</AlertDescription>
        </Alert>
        <p v-if="!batch && addedCount > 0" role="status">
          {{ t('photos.notifications.added', { count: addedCount }) }}
        </p>

        <ul class="flex flex-col divide-y">
          <li
            v-for="photo in photos"
            :key="photo.key"
            class="flex items-center gap-3 py-3 first:pt-0"
            :data-sent-photo="photo.status"
          >
            <PhotoThumbnail
              v-if="photo.thumbnail !== undefined"
              :src="photo.thumbnail"
              class="size-14 shrink-0"
            />
            <div v-else class="size-14 shrink-0 rounded-md bg-muted" />
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <p class="truncate text-sm text-muted-foreground">{{ photo.file.name }}</p>
              <p v-if="photo.blocked" class="text-sm text-destructive">{{ photo.blocked }}</p>
              <p v-else-if="photo.status === 'added'" class="text-sm font-medium">
                {{ t('photos.upload.sent') }}
              </p>
              <progress
                v-else-if="photo.status === 'sending'"
                class="h-2 w-full accent-primary"
                :value="photo.progress"
                :aria-label="t('photos.upload.photo_progress', { name: photo.file.name })"
              />
            </div>
          </li>
        </ul>
      </template>

      <DialogFooter>
        <BatchProgress v-if="batch" :batch="batch" />
        <template v-else>
          <Button
            type="button"
            :variant="!notSent && sendable.length > 0 ? 'secondary' : 'default'"
            @click="finish()"
          >
            {{ t('log.photos.finish') }}
          </Button>
          <Button v-if="!notSent && sendable.length > 0" type="submit">
            {{ t('log.photos.retry') }}
          </Button>
        </template>
      </DialogFooter>
    </form>

    <StopSendingDialog v-model:open="confirmingStop" @stop="stop" />
  </ResponsiveDialog>
</template>
