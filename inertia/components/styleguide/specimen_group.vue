<script setup lang="ts">
/**
 * A titled part of the styleguide.
 */
const props = defineProps<{ id: string; title: string }>()
</script>

<template>
  <section :id="props.id" class="flex scroll-mt-4 flex-col gap-6" :aria-labelledby="`${id}-title`">
    <h2 :id="`${id}-title`" class="border-b pb-2 text-xl font-semibold">{{ props.title }}</h2>
    <slot />
  </section>
</template>
