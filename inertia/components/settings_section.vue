<script setup lang="ts">
/**
 * Section of a settings page (docs/ui.md): its title and description on
 * the left on desktop (a third), its content on the right. "danger" marks
 * the last section, for the actions that cannot be undone or that remove
 * something.
 */
const props = defineProps<{ title: string; description?: string; danger?: boolean }>()
</script>

<template>
  <section class="grid gap-x-10 gap-y-4 py-8 first:pt-0 md:grid-cols-3">
    <div class="flex flex-col gap-1">
      <h2 class="font-semibold" :class="{ 'text-destructive': props.danger }">
        {{ props.title }}
      </h2>
      <p v-if="props.description" class="text-sm text-muted-foreground">
        {{ props.description }}
      </p>
    </div>
    <div class="min-w-0 md:col-span-2">
      <slot />
    </div>
  </section>
</template>
