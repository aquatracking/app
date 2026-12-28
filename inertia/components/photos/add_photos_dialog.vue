<script setup lang="ts">
import { toast } from 'vue-sonner'
import { useEventListener } from '@vueuse/core'
import { Crop as CropIcon, X } from '@lucide/vue'
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { usePage } from '@inertiajs/vue3'
import type { Crop } from '~/photos/crop'
import { sendPhoto } from '~/photos/photo_upload'
import { filePreview } from '~/photos/photo_preview'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { useNow } from '~/composables/use_now'
import { useI18n } from '~/composables/use_i18n'
import { Textarea } from '~/components/ui/textarea'
import { DialogFooter } from '~/components/ui/dialog'
import { dateIn } from '~/composables/use_vivarium'
import CropForm from '~/components/photos/crop_form.vue'
import { Alert, AlertDescription } from '~/components/ui/alert'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import PhotoThumbnail from '~/components/photos/photo_thumbnail.vue'
import { Field, FieldError, FieldLabel } from '~/components/ui/field'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '~/components/ui/alert-dialog'

/**
 * The window "Add photos" (docs/features/22-gallery.md): "choose" opens
 * the choice of files of the device, then the window lists them. They are
 * sent one by one, without leaving the page, which reloads its grid on
 * "added".
 */
const props = defineProps<{ vivariumId: string }>()
const emit = defineEmits<{ added: [] }>()

interface Draft {
  key: number
  file: File
  /** Undefined while the file is read, null when it cannot be. */
  thumbnail: string | null | undefined
  takenOn: string
  /** The file has no usable date: today is proposed. */
  dateToCheck: boolean
  caption: string
  crop: Crop | null
  status: 'ready' | 'sending' | 'added'
  progress: number
  /** Why the file itself can never be sent. */
  blocked: string | null
  errors: Record<string, string>
}

const MAX_BYTES = 15 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const CROP_FIELDS = ['cropX', 'cropY', 'cropWidth', 'cropHeight']

const { t } = useI18n()
const page = usePage()
const now = useNow()
const today = computed(() => dateIn(now.value, page.props.timezone))

const picker = useTemplateRef<HTMLInputElement>('picker')
const isOpen = ref(false)
const drafts = ref<Draft[]>([])
const reading = ref(false)

/** The photos added since the window opened. */
const addedCount = ref(0)
/** Whether "Try again" takes the place of "Send". */
const attempted = ref(false)
/** Why the batch stopped, if it did. */
const stopReason = ref<string | null>(null)
/** The photo being sent and the number of those of the batch. */
const batch = ref<{ current: number; total: number; progress: number } | null>(null)
const confirmingStop = ref(false)

let sending: AbortController | null = null
let lastKey = 0
/** The first photo of those last chosen. */
let firstKey = 0

const sendable = computed(() => drafts.value.filter(({ blocked }) => !blocked))

function choose() {
  picker.value?.click()
}
defineExpose({ choose })

/**
 * Some devices give no type: the server recognizes the content anyway.
 */
function reasonToBlock({ name, type, size }: File) {
  const accepted = type ? TYPES.includes(type) : /\.(jpe?g|png|webp)$/i.test(name)
  if (!accepted) return t('photos.upload.wrong_format')
  return size > MAX_BYTES ? t('photos.upload.too_large') : null
}

function onChosen() {
  const files = [...(picker.value!.files ?? [])]
  // The same files can be chosen again
  picker.value!.value = ''
  if (files.length === 0) return

  drafts.value = files.map((file) => {
    const blocked = reasonToBlock(file)
    return {
      key: ++lastKey,
      file,
      thumbnail: blocked ? null : undefined,
      takenOn: '',
      dateToCheck: false,
      caption: '',
      crop: null,
      status: 'ready',
      progress: 0,
      blocked,
      errors: {},
    }
  })
  firstKey = drafts.value[0].key
  addedCount.value = 0
  attempted.value = false
  stopReason.value = null
  isOpen.value = true
  void read(drafts.value)
}

/**
 * The dates first, which the photos wait for to leave. Then the previews,
 * one photo at a time: a phone has no memory for all of them.
 */
async function read(chosen: Draft[]) {
  const readable = chosen.filter(({ blocked }) => !blocked)

  reading.value = true
  const dates = await import('~/photos/photo_date').catch(() => null)
  for (const draft of readable) {
    const day = (await dates?.dayTaken(draft.file)) ?? null
    const usable = day !== null && day <= today.value
    draft.takenOn = usable ? day : today.value
    draft.dateToCheck = !usable
  }
  // The window may have been closed and opened again with other files
  if (chosen[0].key !== firstKey) return
  reading.value = false

  for (const draft of readable) {
    // Closed, or taken off the list
    if (!isOpen.value || !drafts.value.includes(draft)) continue
    const thumbnail = await filePreview(draft.file)
    // Cropped meanwhile, it has the preview of what is kept
    if (draft.thumbnail === undefined) draft.thumbnail = thumbnail
  }
}

function remove(draft: Draft) {
  drafts.value = drafts.value.filter((one) => one !== draft)
  if (drafts.value.length === 0) isOpen.value = false
}

/**
 * Sends the photos one by one. One that is refused stays with its reason
 * and the next ones leave; a reason that holds for all of them stops the
 * batch (docs/features/22-gallery.md, "Erreurs").
 */
async function send() {
  if (sending || reading.value) return
  const { signal } = (sending = new AbortController())
  const photos = [...sendable.value]
  const countBefore = addedCount.value
  attempted.value = true
  stopReason.value = null
  for (const draft of photos) draft.errors = {}

  for (const [index, draft] of photos.entries()) {
    const total = photos.length
    batch.value = { current: index + 1, total, progress: index / total }
    draft.status = 'sending'
    draft.progress = 0
    const outcome = await sendPhoto(props.vivariumId, draft, {
      signal,
      onProgress: (part) => {
        draft.progress = part
        batch.value = { current: index + 1, total, progress: (index + part) / total }
      },
    })
    draft.status = outcome.kind === 'added' ? 'added' : 'ready'

    if (outcome.kind === 'added') {
      addedCount.value++
    } else if (outcome.kind === 'refused') {
      draft.errors = outcome.errors
      if (outcome.tooLarge || outcome.errors.image) {
        draft.blocked =
          outcome.errors.image ??
          outcome.message ??
          t(outcome.tooLarge ? 'photos.upload.too_large' : 'photos.upload_errors.server')
      } else if (Object.keys(outcome.errors).length === 0) {
        draft.errors = { image: outcome.message ?? t('photos.upload_errors.server') }
      }
    } else {
      stopReason.value =
        outcome.message ??
        t(outcome.offline ? 'photos.upload_errors.network' : 'photos.upload_errors.server')
      break
    }
  }

  sending = null
  batch.value = null
  confirmingStop.value = false
  drafts.value = drafts.value.filter(({ status }) => status !== 'added')

  // Stopped by the user, the photo on its way may have been saved
  if (addedCount.value > countBefore || signal.aborted) emit('added')
  if (drafts.value.length === 0 || signal.aborted) {
    isOpen.value = false
    if (addedCount.value > 0) {
      toast.success(t('photos.notifications.added', { count: addedCount.value }))
    }
  }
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

const cropped = ref<Draft | null>(null)

function onCropped(crop: Crop | null, thumbnail: string) {
  if (cropped.value) {
    cropped.value.crop = crop
    cropped.value.thumbnail = thumbnail
    for (const field of CROP_FIELDS) delete cropped.value.errors[field]
  }
  cropped.value = null
}

/**
 * The errors that no field of the line shows.
 */
function lineErrors({ blocked, errors }: Draft) {
  const reasons = [blocked ?? errors.image, ...CROP_FIELDS.map((field) => errors[field])]
  return [...new Set(reasons.filter((reason) => reason !== undefined && reason !== null))]
}
</script>

<template>
  <input
    ref="picker"
    type="file"
    multiple
    hidden
    :accept="TYPES.join(',')"
    data-photo-picker
    @change="onChosen"
  />

  <ResponsiveDialog v-model:open="open" :title="t('photos.add')">
    <form class="flex flex-col gap-4" novalidate @submit.prevent="send">
      <Alert v-if="stopReason" variant="destructive">
        <AlertDescription>{{ stopReason }}</AlertDescription>
      </Alert>
      <p v-if="attempted && !batch && addedCount > 0" role="status">
        {{ t('photos.notifications.added', { count: addedCount }) }}
      </p>

      <ul class="flex flex-col divide-y">
        <li
          v-for="draft in drafts"
          :key="draft.key"
          class="flex gap-3 py-4 first:pt-0"
          :data-draft="draft.status"
        >
          <PhotoThumbnail
            v-if="draft.thumbnail !== undefined"
            :src="draft.thumbnail"
            class="size-20 shrink-0"
          />
          <div v-else class="size-20 shrink-0 rounded-md bg-muted" />

          <div class="flex min-w-0 flex-1 flex-col gap-3">
            <p class="truncate text-sm text-muted-foreground">{{ draft.file.name }}</p>
            <FieldError :errors="lineErrors(draft)" />
            <template v-if="!draft.blocked">
              <Field :data-invalid="!!draft.errors.takenOn">
                <FieldLabel :for="`draft-${draft.key}-taken-on`">
                  {{ t('photos.form.taken_on') }}
                </FieldLabel>
                <Input
                  :id="`draft-${draft.key}-taken-on`"
                  v-model="draft.takenOn"
                  type="date"
                  :max="today"
                  :disabled="reading || !!batch"
                  :aria-invalid="!!draft.errors.takenOn"
                  :aria-describedby="draft.dateToCheck ? `draft-${draft.key}-check` : undefined"
                  @update:model-value="draft.dateToCheck = false"
                />
                <p
                  v-if="draft.dateToCheck"
                  :id="`draft-${draft.key}-check`"
                  class="text-sm text-muted-foreground"
                >
                  {{ t('photos.upload.date_to_check') }}
                </p>
                <FieldError :errors="[draft.errors.takenOn]" />
              </Field>
              <Field :data-invalid="!!draft.errors.caption">
                <FieldLabel :for="`draft-${draft.key}-caption`">
                  {{ t('photos.form.caption') }}
                </FieldLabel>
                <Textarea
                  :id="`draft-${draft.key}-caption`"
                  v-model="draft.caption"
                  maxlength="500"
                  :disabled="!!batch"
                  :aria-invalid="!!draft.errors.caption"
                />
                <FieldError :errors="[draft.errors.caption]" />
              </Field>
            </template>

            <p v-if="draft.status === 'added'" class="text-sm font-medium">
              {{ t('photos.upload.sent') }}
            </p>
            <progress
              v-else-if="draft.status === 'sending'"
              class="h-2 w-full accent-primary"
              :value="draft.progress"
              :aria-label="t('photos.upload.photo_progress', { name: draft.file.name })"
            />
            <div v-else-if="!batch" class="flex flex-wrap gap-2">
              <Button
                v-if="!draft.blocked"
                type="button"
                variant="secondary"
                :aria-label="`${t('photos.upload.crop')} ${draft.file.name}`"
                @click="cropped = draft"
              >
                <CropIcon />{{ t('photos.upload.crop') }}
              </Button>
              <Button
                type="button"
                variant="ghost"
                :aria-label="`${t('photos.upload.remove')} ${draft.file.name}`"
                @click="remove(draft)"
              >
                <X />{{ t('photos.upload.remove') }}
              </Button>
            </div>
          </div>
        </li>
      </ul>

      <DialogFooter>
        <div v-if="batch" class="flex w-full flex-col gap-2">
          <p aria-live="polite">
            {{ t('photos.upload.progress', { current: batch.current, total: batch.total }) }}
          </p>
          <progress
            class="h-2 w-full accent-primary"
            :value="batch.progress"
            :aria-label="t('photos.upload.batch_progress')"
          />
        </div>
        <Button v-else-if="sendable.length > 0" type="submit" :disabled="reading">
          {{ t(attempted ? 'photos.upload.retry' : 'photos.upload.submit') }}
        </Button>
        <Button v-else type="button" variant="secondary" @click="open = false">
          {{ t('app.close') }}
        </Button>
      </DialogFooter>
    </form>

    <!-- In the window: outside, the panel of a mobile, mounted later, would cover it -->
    <AlertDialog v-model:open="confirmingStop">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ t('photos.upload.stop_title') }}</AlertDialogTitle>
          <AlertDialogDescription>{{ t('photos.upload.stop_description') }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('photos.upload.stop_cancel') }}</AlertDialogCancel>
          <Button type="button" variant="destructive" @click="stop">
            {{ t('photos.upload.stop_submit') }}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </ResponsiveDialog>

  <ResponsiveDialog
    :open="cropped !== null"
    :title="t('photos.crop.title')"
    @update:open="(value) => !value && (cropped = null)"
  >
    <CropForm
      v-if="cropped"
      :file="cropped.file"
      :crop="cropped.crop"
      @save="onCropped"
      @close="cropped = null"
    />
  </ResponsiveDialog>
</template>
