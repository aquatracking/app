<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { photoRow, photoUrl } from '#helpers/entry_photos'
import PhotoThumbnail from '~/components/photos/photo_thumbnail.vue'

/**
 * The photos of an entry of the log (docs/features/23-log-photos.md,
 * "Affichage sur une entrée"): 4 at most, the last one telling how many
 * more there are. The page opens them in full screen.
 */
const props = defineProps<{ entry: Pick<Data.LogEntry, 'id' | 'photos'> }>()
const emit = defineEmits<{ open: [id: string] }>()

const { t } = useI18n()
const page = usePage()

const thumbnails = computed(() => {
  const { shown, hidden } = photoRow(props.entry.photos)
  return shown.map((photo, index) => {
    const total = props.entry.photos.length
    const label = photo.caption ?? t('log.photos.position', { current: index + 1, total })
    const more = index === shown.length - 1 ? hidden : 0
    return {
      photo,
      more,
      label: more > 0 ? t('log.photos.more_label', { label, count: more }) : label,
    }
  })
})
</script>

<template>
  <div
    v-if="thumbnails.length > 0"
    role="group"
    :aria-label="t('log.photos.label')"
    class="mt-1.5 grid max-w-sm grid-cols-4 gap-1.5"
    :data-entry-photos="props.entry.id"
  >
    <a
      v-for="{ photo, more, label } in thumbnails"
      :key="photo.id"
      :href="photoUrl(page.url, photo.id)"
      class="block rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring"
      :aria-label="label"
      :data-entry-photo="photo.id"
      @click.exact.prevent="emit('open', photo.id)"
    >
      <PhotoThumbnail :src="photo.thumbnailUrl">
        <span
          v-if="more > 0"
          class="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-semibold text-white"
          aria-hidden="true"
          data-more-photos
          >{{ t('log.photos.more', { count: more }) }}</span
        >
      </PhotoThumbnail>
    </a>
  </div>
</template>
