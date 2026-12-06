<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { ListChecks } from '@lucide/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Link } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useVivarium } from '~/composables/use_vivarium'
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
 * tracked measure (feature 07). The other pages of the vivarium are
 * sections of the sidebar (docs/ui.md).
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forDashboard']
  tiles: Data.Tile[]
  readingFields: Data.MeasureTypeDefinition[]
  logCategories: Data.LogCategory[]
  doseUnits: string[]
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
}>()

const { t } = useI18n()
const { profileLabel, ageLabel, volumeLabel } = useVivarium()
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

    <section
      v-if="props.tiles.length > 0"
      class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
    >
      <MeasureTile
        v-for="tile in props.tiles"
        :key="tile.measureType.code"
        :vivarium-id="props.vivarium.id"
        :tile="tile"
      />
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
