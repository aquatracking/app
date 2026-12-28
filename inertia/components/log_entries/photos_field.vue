<script setup lang="ts">
import { ImagePlus, X } from '@lucide/vue'
import type { Data } from '@generated/data'
import { computed, nextTick, useTemplateRef } from 'vue'
import { PHOTO_TYPES } from '~/photos/photo_file'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
import { useI18n } from '~/composables/use_i18n'
import { MAX_LOG_ENTRY_PHOTOS } from '#helpers/entry_photos'
import PhotoThumbnail from '~/components/photos/photo_thumbnail.vue'
import { Field, FieldLabel, FieldTitle } from '~/components/ui/field'
import type { ChosenPhoto, ChosenPhotos } from '~/composables/use_log_photos'

/**
 * The photos of an entry in its form (docs/features/23-log-photos.md): those
 * it already has, deleted in full screen only, and those chosen here, which
 * are sent once the entry is saved.
 */
const props = defineProps<{
  attached: Data.Photo[]
  photos: ChosenPhotos
  /** The entry is being saved: what leaves with it is settled. */
  disabled: boolean
}>()

const { t } = useI18n()
const chosen = computed(() => props.photos.chosen)
const accepted = computed(() => chosen.value.photos.filter(({ blocked }) => !blocked))
const refused = computed(() => chosen.value.photos.filter(({ blocked }) => blocked))
const full = computed(
  () => props.attached.length + chosen.value.photos.length >= MAX_LOG_ENTRY_PHOTOS
)

const picker = useTemplateRef<HTMLInputElement>('picker')
const field = useTemplateRef<HTMLElement>('field')

function onChosen() {
  const files = [...(picker.value!.files ?? [])]
  // The same files can be chosen again
  picker.value!.value = ''
  if (files.length > 0) props.photos.add(files, props.attached.length)
}

/** The focus goes to "Add photos", as its button is gone. */
async function remove(photo: ChosenPhoto) {
  props.photos.remove(photo)
  await nextTick()
  field.value?.querySelector<HTMLElement>('[data-add-photos]')?.focus()
}
</script>

<template>
  <div ref="field">
    <Field aria-labelledby="log-photos-label" data-log-photos>
      <FieldTitle id="log-photos-label">
        {{ t('log.photos.label') }}
        <span class="font-normal text-muted-foreground">{{ t('log.form.optional') }}</span>
      </FieldTitle>

      <ul
        v-if="props.attached.length > 0 || accepted.length > 0"
        class="grid grid-cols-4 gap-2 sm:grid-cols-5"
      >
        <li v-for="(photo, index) in props.attached" :key="photo.id">
          <PhotoThumbnail :src="photo.thumbnailUrl" />
          <span class="sr-only">{{
            photo.caption ??
            t('log.photos.position', { current: index + 1, total: props.attached.length })
          }}</span>
        </li>
        <li v-for="photo in accepted" :key="photo.key" class="relative" data-chosen-photo>
          <PhotoThumbnail v-if="photo.thumbnail !== undefined" :src="photo.thumbnail" />
          <div v-else class="aspect-square rounded-md bg-muted" />
          <button
            type="button"
            class="group absolute top-0 right-0 flex size-11 items-start justify-end p-1 outline-none disabled:opacity-50"
            :aria-label="t('log.photos.remove_named', { name: photo.file.name })"
            :disabled="props.disabled"
            @click="remove(photo)"
          >
            <span
              class="flex size-6 items-center justify-center rounded-full border bg-background text-foreground group-focus-visible:ring-3 group-focus-visible:ring-ring"
            >
              <X class="size-4" aria-hidden="true" />
            </span>
          </button>
        </li>
      </ul>

      <ul v-if="refused.length > 0" class="flex flex-col gap-2">
        <li
          v-for="photo in refused"
          :key="photo.key"
          class="flex items-center gap-3 text-sm"
          data-refused-photo
        >
          <div class="min-w-0 flex-1">
            <p class="truncate text-muted-foreground">{{ photo.file.name }}</p>
            <p class="text-destructive">{{ photo.blocked }}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            :aria-label="t('log.photos.remove_named', { name: photo.file.name })"
            :disabled="props.disabled"
            @click="remove(photo)"
          >
            <X />{{ t('log.photos.remove') }}
          </Button>
        </li>
      </ul>

      <p role="status" class="text-sm text-destructive empty:hidden">
        <template v-if="chosen.tooMany > 0">{{
          t('log.photos.too_many', { count: chosen.tooMany })
        }}</template>
      </p>

      <!-- Without name: the photos do not leave with the form -->
      <input
        ref="picker"
        type="file"
        multiple
        hidden
        :accept="PHOTO_TYPES"
        data-photo-picker
        @change="onChosen"
      />
      <Button
        type="button"
        variant="secondary"
        :disabled="full || props.disabled"
        data-add-photos
        @click="picker?.click()"
      >
        <ImagePlus />{{ t('log.photos.add') }}
      </Button>
    </Field>

    <Field v-if="chosen.photos.length > 0" orientation="horizontal" class="mt-3">
      <Checkbox
        id="log-photos-in-gallery"
        :model-value="chosen.inGallery"
        :disabled="props.disabled"
        @update:model-value="(checked) => (chosen.inGallery = checked === true)"
      />
      <FieldLabel for="log-photos-in-gallery">{{ t('log.photos.add_to_gallery') }}</FieldLabel>
    </Field>
  </div>
</template>
