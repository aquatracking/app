<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { Fish, Leaf, Sprout } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'

/**
 * The photo of a vivarium, or an illustration of its kind when it has
 * none or its file cannot be loaded (e.g. missing from the disk). As an
 * avatar ("avatar"), it fills its container, square, with a smaller icon.
 * The illustration is a span: rendered by the server inside a paragraph,
 * a div would close it.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'kind' | 'name' | 'imageUrl'>
  avatar?: boolean
}>()

const { t } = useI18n()

const failed = ref(false)
const image = useTemplateRef('image')
// With SSR the browser may fail to load the image before hydration attaches
// the error listener.
onMounted(() => {
  if (image.value?.complete && image.value.naturalWidth === 0) failed.value = true
})
watch(
  () => props.vivarium.imageUrl,
  () => {
    failed.value = false
  }
)

const illustration = computed(
  () =>
    ({
      aquarium: { icon: Fish, class: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300' },
      terrarium: {
        icon: Sprout,
        class: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
      },
      paludarium: {
        icon: Leaf,
        class: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
      },
    })[props.vivarium.kind]
)
</script>

<template>
  <img
    v-if="props.vivarium.imageUrl && !failed"
    ref="image"
    :src="props.vivarium.imageUrl"
    :alt="t('vivariums.image.alt', { name: props.vivarium.name })"
    class="w-full object-cover"
    :class="props.avatar ? 'size-full' : 'aspect-video'"
    @error="failed = true"
  />
  <span
    v-else
    class="flex w-full items-center justify-center"
    :class="[illustration.class, props.avatar ? 'size-full' : 'aspect-video']"
    aria-hidden="true"
  >
    <component :is="illustration.icon" :class="props.avatar ? 'size-4' : 'size-12'" />
  </span>
</template>
