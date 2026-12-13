<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Head } from '@inertiajs/vue3'
import { ListChecks } from '@lucide/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Link } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useVivarium } from '~/composables/use_vivarium'
import { logFormLiveProps, useLiveUpdates } from '~/composables/use_live_updates'
import PageHeader from '~/components/page_header.vue'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'
import VivariumSharing from '~/components/vivariums/vivarium_sharing.vue'
import MeasureTile from '~/components/charts/measure_tile.vue'
import AddDialog from '~/components/log_entries/add_dialog.vue'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '~/components/ui/empty'

defineOptions({ layout: AppLayout })

/**
 * Dashboard of a vivarium: its photo and header, with "Add" (a reading,
 * feature 06, or an entry of the log, feature 13), then one tile per
 * tracked measure (feature 07), in a grid of one, two then three columns
 * by its own width, not that of the window, which ignores the sidebar
 * (container query; the tiles are compact in one column, feature 14).
 * The other pages of the vivarium are sections of the sidebar
 * (docs/ui.md).
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forDashboard']
  tiles: Data.Tile[]
  readingFields: Data.MeasureTypeDefinition[]
  logCategories: Data.LogCategory[]
  doseUnits: string[]
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  /**
   * Options of the "Completes" field of the form of a log entry, read by
   * it from the page (docs/features/15-routine.md).
   */
  recurringTaskOptions: Data.RecurringTask.Variants['forOption'][]
  plannedEntryOptions: Data.PlannedEntry.Variants['forOption'][]
  /**
   * Options of the "Inhabitant" field of the form of a log entry
   * (docs/features/17-population.md).
   */
  inhabitantOptions: Data.Inhabitant.Variants['forOption'][]
}>()

const { t } = useI18n()
const { profileLabel, ageLabel, volumeLabel } = useVivarium()

/**
 * The tiles follow the measures of the vivarium, the "Completes" field
 * its log and routine (docs/features/16-live-updates.md). Not on an
 * archived vivarium, read-only.
 */
useLiveUpdates({
  vivariumId: () => props.vivarium.id,
  enabled: () => !props.vivarium.isArchived,
  props: (topics) => [
    ...(topics.has('measures') ? ['tiles'] : []),
    ...logFormLiveProps(topics, props),
  ],
})

/**
 * Whether the "Add" window is open. "?add=reading", from a line of the
 * "To do" list of the home page (docs/features/14-measure-schedule.md),
 * opens it on arrival: read once mounted, so that SSR and hydration
 * match, and ignored on an archived vivarium, which has no window. It is
 * removed from the URL as soon as it is read, keeping the state of
 * Inertia: a reload, or going back after the reading is saved (the
 * redirection adds an entry to the history), does not open the window
 * again.
 */
const adding = ref(false)
onMounted(() => {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('add')) {
    return
  }
  adding.value = url.searchParams.get('add') === 'reading' && !props.vivarium.isArchived
  url.searchParams.delete('add')
  window.history.replaceState(window.history.state, '', url)
})
</script>

<template>
  <Head :title="props.vivarium.name" />
  <!-- On mobile, room for the floating "Add" button at the end of the page -->
  <div class="flex flex-col gap-8" :class="{ 'pb-16 md:pb-0': !props.vivarium.isArchived }">
    <div class="grid items-start gap-6 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <div class="overflow-hidden rounded-xl border">
        <VivariumPicture :vivarium="props.vivarium" />
      </div>
      <PageHeader :title="props.vivarium.name" :description="profileLabel(props.vivarium)">
        <div class="flex flex-col gap-1 text-sm text-muted-foreground">
          <p>
            <template v-if="props.vivarium.volumeLiters !== null">
              {{ volumeLabel(props.vivarium.volumeLiters) }} ·
            </template>
            {{ ageLabel(props.vivarium.startedOn) }}
          </p>
          <VivariumSharing :vivarium="props.vivarium" />
        </div>
        <p v-if="props.vivarium.description" class="mt-2 whitespace-pre-line">
          {{ props.vivarium.description }}
        </p>
        <template v-if="!props.vivarium.isArchived" #actions>
          <AddDialog
            v-model:open="adding"
            :vivarium="props.vivarium"
            :reading-fields="props.readingFields"
            :categories="props.logCategories"
            :dose-units="props.doseUnits"
            :product-suggestions="props.productSuggestions"
            :task-suggestions="props.taskSuggestions"
          />
        </template>
      </PageHeader>
    </div>

    <section v-if="props.tiles.length > 0" class="@container">
      <div class="grid grid-cols-1 gap-3 @[31rem]:grid-cols-2 @[46rem]:grid-cols-3">
        <MeasureTile
          v-for="tile in props.tiles"
          :key="tile.measureType.code"
          :vivarium-id="props.vivarium.id"
          :tile="tile"
        />
      </div>
    </section>
    <Empty v-else class="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon"><ListChecks /></EmptyMedia>
        <EmptyDescription>{{ t('charts.tiles.no_tracked') }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent v-if="props.vivarium.isOwner && !props.vivarium.isArchived">
        <Button variant="outline" size="sm" as-child>
          <Link route="tracked_measures.index" :params="{ id: props.vivarium.id }">{{
            t('charts.tiles.add_tracked')
          }}</Link>
        </Button>
      </EmptyContent>
    </Empty>
  </div>
</template>
