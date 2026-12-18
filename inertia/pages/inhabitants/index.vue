<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight, Shrimp, Sprout } from '@lucide/vue'
import { Head, usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { usePopulation } from '~/composables/use_population'
import { useRoutine } from '~/composables/use_routine'
import PageHeader from '~/components/page_header.vue'
import InhabitantDialog from '~/components/inhabitants/inhabitant_dialog.vue'
import PlannedSection from '~/components/inhabitants/planned_section.vue'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '~/components/ui/empty'

defineOptions({ layout: AppLayout })

/**
 * Population of a vivarium (docs/features/17-population.md): its current
 * inhabitants, fauna then flora, each a link to its page, then its former
 * inhabitants, folded, under what is planned for them ("Planned"), which
 * comes back here. "New inhabitant" opens the window of the card and of
 * the first entry. A planned inhabitant
 * (docs/features/18-planned-inhabitants.md) is under "Planned" by its
 * arrivals and births, and under its group with its number planned.
 * Read-only on an archived vivarium.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  inhabitants: Data.Inhabitant[]
  plannedInhabitants: Data.Inhabitant[]
  formerInhabitants: Data.Inhabitant[]
  speciesSuggestions?: Data.SpeciesSuggestion[]
  planned: Data.AgendaItem[]
  today: string
  recurrenceOptions: {
    frequencies: string[]
    maxIntervals: Record<string, number>
    monthWeeks: number[]
    weekdays: number[]
  }
  logCategories: Data.LogCategory[]
  doseUnits: string[]
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  /**
   * Options of the "Completes" and "Inhabitant" fields of the form of a
   * log entry, read by it from the page.
   */
  recurringTaskOptions: Data.RecurringTask.Variants['forOption'][]
  plannedEntryOptions: Data.PlannedEntry.Variants['forOption'][]
  inhabitantOptions: Data.Inhabitant.Variants['forOption'][]
}>()

const { t } = useI18n()
const { countLabel, movementLabel, longDate } = usePopulation()
const { dateLabel } = useRoutine()
const page = usePage()

/**
 * What a planned inhabitant shows in place of its number and of "Since":
 * the sum of the numbers of its arrivals and births planned, and the
 * first of them in the order of "Planned".
 */
function plannedSummary(inhabitant: Data.Inhabitant) {
  const entries = props.planned.flatMap(({ entry }) =>
    entry?.inhabitantId === inhabitant.id &&
    (entry.movement === 'arrival' || entry.movement === 'birth')
      ? [entry]
      : []
  )
  const quantities = entries.flatMap(({ quantity }) => quantity ?? [])
  const first = entries[0]
  return {
    count:
      quantities.length > 0
        ? t('population.planned_count', { count: quantities.reduce((sum, one) => sum + one, 0) })
        : t('population.planned'),
    when: first
      ? first.dueOn
        ? t('population.planned_on', {
            movement: movementLabel(first.movement!),
            date: dateLabel(first.dueOn),
          })
        : t('population.planned_undated', { movement: movementLabel(first.movement!) })
      : null,
  }
}

const groups = computed(() =>
  (
    [
      { kind: 'fauna', icon: Shrimp },
      { kind: 'flora', icon: Sprout },
    ] as const
  )
    .map((group) => ({
      ...group,
      inhabitants: [...props.inhabitants, ...props.plannedInhabitants]
        .filter(({ kind }) => kind === group.kind)
        .sort((one, other) => one.displayName.localeCompare(other.displayName, page.props.locale))
        .map((inhabitant) => ({
          ...inhabitant,
          plannedSummary: inhabitant.planned ? plannedSummary(inhabitant) : null,
        })),
    }))
    .filter(({ inhabitants }) => inhabitants.length > 0)
)

const creating = ref(false)
</script>

<template>
  <Head :title="t('population.title')" />
  <!-- On mobile, room for the floating "New inhabitant" button at the end of the page -->
  <div class="flex flex-col gap-6" :class="{ 'pb-16 md:pb-0': !props.vivarium.isArchived }">
    <PageHeader
      :title="t('population.title')"
      :description="t('population.description', { count: props.inhabitants.length })"
    >
      <template v-if="!props.vivarium.isArchived" #actions>
        <InhabitantDialog
          v-model:open="creating"
          :vivarium-id="props.vivarium.id"
          :species-suggestions="props.speciesSuggestions"
        />
      </template>
    </PageHeader>

    <PlannedSection
      :items="props.planned"
      :vivarium="props.vivarium"
      :categories="props.logCategories"
      :dose-units="props.doseUnits"
      :recurrence-options="props.recurrenceOptions"
      :today="props.today"
      :product-suggestions="props.productSuggestions"
      :task-suggestions="props.taskSuggestions"
      :return-to="{ from: 'population' }"
    />

    <Empty
      v-if="
        props.inhabitants.length === 0 &&
        props.plannedInhabitants.length === 0 &&
        props.formerInhabitants.length === 0
      "
      class="border border-dashed"
    >
      <EmptyHeader>
        <EmptyMedia variant="icon"><Shrimp /></EmptyMedia>
        <EmptyTitle>{{ t('population.empty.title') }}</EmptyTitle>
        <EmptyDescription>{{ t('population.empty.description') }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent v-if="!props.vivarium.isArchived">
        <Button variant="outline" size="sm" data-empty-action @click="creating = true">{{
          t('population.new')
        }}</Button>
      </EmptyContent>
    </Empty>

    <p
      v-else-if="props.inhabitants.length === 0 && props.plannedInhabitants.length === 0"
      class="text-muted-foreground"
      data-only-former
    >
      {{ t('population.empty.only_former') }}
    </p>

    <div v-if="groups.length > 0" class="grid items-start gap-6 md:grid-cols-2">
      <section
        v-for="group in groups"
        :key="group.kind"
        class="flex flex-col gap-2"
        :data-group="group.kind"
      >
        <h2 class="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <component :is="group.icon" class="size-4" aria-hidden="true" />
          {{ t(`population.kinds.${group.kind}`) }}
        </h2>
        <ul class="divide-y rounded-lg border">
          <li
            v-for="inhabitant in group.inhabitants"
            :key="inhabitant.id"
            :data-inhabitant="inhabitant.id"
          >
            <Link
              route="inhabitants.show"
              :params="{ id: props.vivarium.id, inhabitantId: inhabitant.id }"
              class="flex items-center gap-3 px-4 py-3 hover:bg-muted/50"
            >
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="font-semibold break-words">{{ inhabitant.displayName }}</span>
                <span
                  v-if="inhabitant.name || inhabitant.scientificName"
                  class="text-sm break-words text-muted-foreground"
                >
                  <template v-if="inhabitant.name">{{ inhabitant.species }}</template>
                  <template v-if="inhabitant.name && inhabitant.scientificName"> · </template>
                  <i v-if="inhabitant.scientificName">{{ inhabitant.scientificName }}</i>
                </span>
              </div>
              <div v-if="inhabitant.plannedSummary" class="flex shrink-0 flex-col items-end">
                <span class="font-semibold text-muted-foreground tabular-nums" data-count>{{
                  inhabitant.plannedSummary.count
                }}</span>
                <span v-if="inhabitant.plannedSummary.when" class="text-xs text-muted-foreground">{{
                  inhabitant.plannedSummary.when
                }}</span>
              </div>
              <div v-else class="flex shrink-0 flex-col items-end">
                <span class="text-2xl font-semibold tabular-nums" data-count>{{
                  countLabel(inhabitant)
                }}</span>
                <span v-if="inhabitant.firstAt" class="text-xs text-muted-foreground">{{
                  t('population.since', { date: longDate(inhabitant.firstAt) })
                }}</span>
              </div>
              <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        </ul>
      </section>
    </div>

    <details
      v-if="props.formerInhabitants.length > 0"
      class="group flex flex-col gap-2"
      :open="props.inhabitants.length === 0 && props.plannedInhabitants.length === 0"
      data-former
    >
      <summary class="cursor-pointer text-sm font-medium text-muted-foreground">
        {{ t('population.former', { count: props.formerInhabitants.length }) }}
      </summary>
      <ul class="mt-2 divide-y rounded-lg border">
        <li
          v-for="inhabitant in props.formerInhabitants"
          :key="inhabitant.id"
          :data-inhabitant="inhabitant.id"
        >
          <Link
            route="inhabitants.show"
            :params="{ id: props.vivarium.id, inhabitantId: inhabitant.id }"
            class="flex items-center gap-3 px-4 py-3 hover:bg-muted/50"
          >
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="font-medium break-words">{{ inhabitant.displayName }}</span>
              <span class="text-sm text-muted-foreground">{{
                inhabitant.departedAt
                  ? t('population.left_on', { date: longDate(inhabitant.departedAt) })
                  : t('population.no_entries')
              }}</span>
            </div>
            <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
      </ul>
    </details>
  </div>
</template>
