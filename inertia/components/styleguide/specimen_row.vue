<script setup lang="ts">
/**
 * One component of the styleguide, in its states.
 */
const props = defineProps<{ title: string }>()
</script>

<template>
  <div class="flex flex-col gap-3">
    <h3 class="text-sm text-muted-foreground">{{ props.title }}</h3>
    <slot />
  </div>
</template>
