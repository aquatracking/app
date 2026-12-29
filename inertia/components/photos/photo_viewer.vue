<script lang="ts">
/** In Photos, a photo comes with its entry of the log, if any. */
export type OpenedPhoto = Data.Photo & Partial<Data.Photo.Variants['withLogEntry']>
</script>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { ChevronLeft, ChevronRight, XIcon } from '@lucide/vue'
import { DialogContent, DialogDescription, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { Link } from '@adonisjs/inertia/vue'
import { urlFor } from '~/client'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useLog } from '~/composables/use_log'
import { useDates } from '~/composables/use_dates'
import { entryPlace } from '#helpers/entry_photos'
import PhotoStage from '~/components/photos/photo_stage.vue'
import PhotoActions from '~/components/photos/photo_actions.vue'

/**
 * A photo over the whole page (docs/ui.md, "Photo en plein écran"), with
 * its date, its caption, its author and its actions, except on an archived
 * vivarium. Mounted while a photo is open; the page, which holds its
 * address, closes it and changes the photo.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  photo: OpenedPhoto
  /**
   * Opened from an entry of the log (docs/features/23-log-photos.md): what
   * goes back to it. The neighbours are then the photos of the entry.
   */
  entryQs?: Record<string, string | number>
  neighbours: { previousId: string | null; nextId: string | null } | null
}>()
const emit = defineEmits<{
  close: []
  show: [id: string]
  gallery: [inGallery: boolean]
  delete: []
  edited: [photo: Data.Photo, change: { dateChanged: boolean }]
  coverChanged: []
}>()

const { t } = useI18n()
const { formatDay } = useDates()
const { categoryLabel } = useLog()

const content = useTemplateRef<InstanceType<typeof DialogContent>>('content')
const stage = useTemplateRef('stage')

const unreadableUrl = ref<string | null>(null)
const readable = computed(() => props.photo.imageUrl !== unreadableUrl.value)

/**
 * Without caption, nothing describes the content.
 */
const describedBy = computed(() => (props.photo.caption ? {} : { 'aria-describedby': undefined }))

const author = computed(() => {
  if (!props.photo.author) return null
  const { name } = props.photo.author
  return name === null ? t('photos.deleted_author') : t('photos.author', { name })
})

/**
 * The entry itself, on the activity from its day.
 */
const entryHref = computed(() => {
  const entry = props.photo.logEntry
  if (!entry) return null
  const { qs, hash } = entryPlace(entry)
  return urlFor('activity.index', { id: props.vivarium.id }, { qs }) + hash
})

function show(id: string | null | undefined) {
  if (id) emit('show', id)
}
const previous = () => show(props.neighbours?.previousId)
const next = () => show(props.neighbours?.nextId)

/**
 * Once a photo is shown, its neighbours are asked for in advance.
 */
function preload() {
  const { previousId, nextId } = props.neighbours ?? {}
  for (const photoId of [nextId, previousId]) {
    if (photoId) {
      new Image().src = urlFor('photo_files.show', { id: props.vivarium.id, photoId })
    }
  }
}

const ZOOM_STEP = 1.2
const KEYS: Record<string, () => void> = {
  'ArrowLeft': previous,
  'ArrowRight': next,
  '+': () => stage.value?.zoomBy(ZOOM_STEP),
  '-': () => stage.value?.zoomBy(1 / ZOOM_STEP),
}

/**
 * With a modifier, a key is a shortcut of the browser.
 */
function onKeydown(event: KeyboardEvent) {
  const action = KEYS[event.key]
  if (!action || event.ctrlKey || event.metaKey || event.altKey) return
  event.preventDefault()
  action()
}

/**
 * The first and the last photo have no button on one side: the focus it
 * had stays in the window, where the arrows work.
 */
watch(
  () => props.photo.id,
  () => {
    const element = content.value?.$el as HTMLElement | undefined
    if (element && !element.contains(document.activeElement)) element.focus()
  },
  { flush: 'post' }
)
</script>

<template>
  <DialogRoot :open="true" @update:open="emit('close')">
    <DialogPortal>
      <DialogContent
        ref="content"
        v-bind="describedBy"
        aria-modal="true"
        class="fixed inset-0 z-50 flex flex-col bg-background pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-foreground outline-none"
        data-photo-viewer
        @keydown="onKeydown"
        @interact-outside.prevent
        @close-auto-focus.prevent
      >
        <div class="flex items-center justify-between px-2 py-1.5">
          <Button variant="ghost" size="icon" :aria-label="t('app.close')" @click="emit('close')">
            <XIcon />
          </Button>
          <PhotoActions
            v-if="!props.vivarium.isArchived"
            :vivarium="props.vivarium"
            :photo="props.photo"
            :entry-qs="props.entryQs"
            :readable="readable"
            @gallery="(inGallery) => emit('gallery', inGallery)"
            @delete="emit('delete')"
            @edited="(photo, change) => emit('edited', photo, change)"
            @cover-changed="emit('coverChanged')"
          />
        </div>

        <div class="relative min-h-0 flex-1">
          <PhotoStage
            v-if="readable"
            ref="stage"
            class="size-full"
            :src="props.photo.imageUrl"
            :label="
              props.photo.caption ?? t('photos.photo_of', { date: formatDay(props.photo.takenOn) })
            "
            @previous="previous"
            @next="next"
            @load="preload"
            @error="unreadableUrl = props.photo.imageUrl"
          />
          <p
            v-else
            class="flex size-full items-center justify-center p-16 text-center text-muted-foreground"
            role="status"
          >
            {{ t('photos.unreadable') }}
          </p>
          <Button
            v-if="props.neighbours?.previousId"
            variant="secondary"
            size="icon"
            class="absolute top-1/2 left-2 -translate-y-1/2"
            :aria-label="t('photos.viewer.previous')"
            @click="previous"
          >
            <ChevronLeft />
          </Button>
          <Button
            v-if="props.neighbours?.nextId"
            variant="secondary"
            size="icon"
            class="absolute top-1/2 right-2 -translate-y-1/2"
            :aria-label="t('photos.viewer.next')"
            @click="next"
          >
            <ChevronRight />
          </Button>
        </div>

        <div
          class="mx-auto flex max-h-[30dvh] w-full max-w-3xl flex-col gap-1 overflow-y-auto px-4 py-3"
          aria-live="polite"
        >
          <DialogTitle class="font-semibold">{{ formatDay(props.photo.takenOn) }}</DialogTitle>
          <DialogDescription v-if="props.photo.caption" class="break-words whitespace-pre-line">
            {{ props.photo.caption }}
          </DialogDescription>
          <p v-if="props.photo.logEntry && entryHref" class="text-sm">
            <Link :href="entryHref" class="underline underline-offset-4" data-attached-to>{{
              t('photos.attached_to', {
                category: categoryLabel(props.photo.logEntry.category),
                date: formatDay(props.photo.logEntry.date),
              })
            }}</Link>
          </p>
          <p v-if="author" class="text-sm text-muted-foreground">{{ author }}</p>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
