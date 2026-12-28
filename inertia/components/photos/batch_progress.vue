<script setup lang="ts">
import type { BatchProgress } from '#helpers/photo_batch'
import { useI18n } from '~/composables/use_i18n'

/**
 * How far the photos of a window that sends them are
 * (docs/features/22-gallery.md), in place of its buttons.
 */
const props = defineProps<{ batch: BatchProgress }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex w-full flex-col gap-2">
    <p aria-live="polite">
      {{ t('photos.upload.progress', { current: props.batch.current, total: props.batch.total }) }}
    </p>
    <progress
      class="h-2 w-full accent-primary"
      :value="props.batch.progress"
      :aria-label="t('photos.upload.batch_progress')"
    />
  </div>
</template>
