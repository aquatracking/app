<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'

/**
 * Links with the look of the tabs of a page (docs/ui.md, "Actions"):
 * between distinct pages, or between the views of one ("samePage"), which
 * then keeps its scroll and its focus.
 *
 * A row that does not fit scrolls. "shortLabel" is what is shown for lack
 * of room; screen readers get the label.
 */
const props = defineProps<{
  label: string
  tabs: { label: string; shortLabel?: string; href: string; current: boolean }[]
  samePage?: boolean
}>()
</script>

<template>
  <nav :aria-label="props.label" class="-m-1 overflow-x-auto p-1" data-link-tabs>
    <ul class="flex w-full min-w-max items-center gap-1 rounded-segments bg-muted p-1 md:w-fit">
      <li v-for="tab in props.tabs" :key="tab.href" class="flex flex-auto">
        <Link
          :href="tab.href"
          class="relative flex h-11 flex-auto items-center justify-center rounded-lg px-1.5 text-[0.9375rem] font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-segment aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:shadow-segment sm:px-4"
          :aria-current="tab.current ? 'page' : undefined"
          :preserve-scroll="props.samePage"
          :preserve-state="props.samePage"
        >
          <template v-if="tab.shortLabel">
            <span aria-hidden="true">{{ tab.shortLabel }}</span>
            <span class="sr-only">{{ tab.label }}</span>
          </template>
          <template v-else>{{ tab.label }}</template>
        </Link>
      </li>
    </ul>
  </nav>
</template>
