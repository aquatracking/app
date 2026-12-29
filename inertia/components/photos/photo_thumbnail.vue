<script setup lang="ts">
import { ImageOff } from '@lucide/vue'
import { onMounted, ref, useTemplateRef, watch } from 'vue'

/**
 * A square photo, of the grid of the photos, of an entry of the log and of
 * the windows where photos are chosen (docs/ui.md): a neutral square without any, or when its
 * file cannot be loaded. The slot is over the photo. What holds it names
 * it: it is hidden from screen readers.
 */
const props = defineProps<{ src: string | null }>()

const failed = ref(false)
const image = useTemplateRef<HTMLImageElement>('image')

watch(
  () => props.src,
  () => (failed.value = false)
)

/**
 * With SSR, the browser may fail to load the image before hydration
 * attaches the listener. One that waits to be in view is not complete.
 */
onMounted(() => {
  if (image.value?.complete && image.value.naturalWidth === 0) failed.value = true
})
</script>

<template>
  <div class="relative aspect-square overflow-hidden rounded-md bg-muted">
    <img
      v-if="props.src && !failed"
      ref="image"
      :src="props.src"
      alt=""
      loading="lazy"
      decoding="async"
      class="size-full object-cover"
      @error="failed = true"
    />
    <div v-else class="flex size-full items-center justify-center text-muted-foreground">
      <ImageOff class="size-6" aria-hidden="true" />
    </div>
    <slot />
  </div>
</template>
