<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import FieldSpecimens from '~/components/styleguide/field_specimens.vue'
import TokenSpecimens from '~/components/styleguide/token_specimens.vue'
import ActionSpecimens from '~/components/styleguide/action_specimens.vue'
import ContentSpecimens from '~/components/styleguide/content_specimens.vue'
import DashboardSpecimens from '~/components/styleguide/dashboard_specimens.vue'
import type { TankShapes } from '~/composables/use_dimensions_sketch'
import { TooltipProvider } from '~/components/ui/tooltip'
import OverlaySpecimens from '~/components/styleguide/overlay_specimens.vue'
import NavigationSpecimens from '~/components/styleguide/navigation_specimens.vue'

/**
 * Every component of the interface in its states, in development only
 * (docs/features/19-interface-redesign.md). A tool for the developers:
 * its own texts are in French, out of the language files.
 */
const props = defineProps<{ tankShapes: TankShapes }>()

const GROUPS = [
  { id: 'jetons', title: 'Jetons' },
  { id: 'actions', title: 'Actions' },
  { id: 'champs', title: 'Champs' },
  { id: 'mesures', title: 'États et étiquettes' },
  { id: 'bac', title: 'Bac vu de face' },
  { id: 'contenus', title: 'Contenus' },
  { id: 'fenetres', title: 'Fenêtres et notifications' },
  { id: 'navigation', title: 'Navigation' },
]
</script>

<template>
  <Head title="Vitrine des composants" />
  <main class="mx-auto flex w-full max-w-5xl flex-col gap-12 p-4 md:p-8">
    <header class="flex flex-col gap-3">
      <h1 class="text-2xl font-semibold">Vitrine des composants</h1>
      <nav aria-label="Sections" class="flex flex-wrap gap-x-4">
        <a
          v-for="group in GROUPS"
          :key="group.id"
          :href="`#${group.id}`"
          class="flex min-h-11 items-center text-primary underline underline-offset-4"
          >{{ group.title }}</a
        >
      </nav>
    </header>
    <TokenSpecimens />
    <ActionSpecimens />
    <FieldSpecimens :tank-shapes="props.tankShapes" />
    <TooltipProvider>
      <DashboardSpecimens />
    </TooltipProvider>
    <ContentSpecimens />
    <OverlaySpecimens />
    <NavigationSpecimens />
  </main>
</template>
