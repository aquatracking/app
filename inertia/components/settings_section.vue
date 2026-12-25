<script setup lang="ts">
/**
 * Section of a settings page (docs/ui.md): its title and description on
 * the left on desktop (a third), its content on the right, in a drawer:
 * a Card, or a list that is itself the drawer, with the action of the
 * section below it.
 */
const props = defineProps<{ title: string; description?: string }>()
</script>

<template>
  <section class="grid gap-x-10 gap-y-4 py-8 first:pt-0 md:grid-cols-3">
    <div class="flex flex-col gap-1">
      <h2 class="text-lg font-semibold">{{ props.title }}</h2>
      <p v-if="props.description" class="text-sm text-muted-foreground">
        {{ props.description }}
      </p>
    </div>
    <div class="min-w-0 md:col-span-2">
      <slot />
    </div>
  </section>
</template>
