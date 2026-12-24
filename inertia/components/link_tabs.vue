<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'

/**
 * Tabs that are links between distinct pages, with the look of the tabs
 * of a page (docs/ui.md, "Actions").
 */
const props = defineProps<{
  label: string
  tabs: { label: string; href: string; current: boolean }[]
}>()
</script>

<template>
  <nav :aria-label="props.label" class="-m-1 overflow-x-auto p-1" data-link-tabs>
    <ul class="flex w-full items-center gap-1 rounded-segments bg-muted p-1 md:w-fit">
      <li v-for="tab in props.tabs" :key="tab.href" class="flex min-w-0 flex-auto">
        <Link
          :href="tab.href"
          class="flex h-11 flex-auto items-center justify-center rounded-lg px-1.5 text-[0.9375rem] font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-segment aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:shadow-segment sm:px-4"
          :aria-current="tab.current ? 'page' : undefined"
          >{{ tab.label }}</Link
        >
      </li>
    </ul>
  </nav>
</template>
