<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, ChevronRight, Shrimp } from '@lucide/vue'
import { Head, usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Card } from '~/components/ui/card'
import { Button } from '~/components/ui/button'
import { useNow } from '~/composables/use_now'
import { useDates } from '~/composables/use_dates'
import { useI18n } from '~/composables/use_i18n'
import { usePopulation } from '~/composables/use_population'
import { isYearAway, useRoutine } from '~/composables/use_routine'
import PageHeader from '~/components/page_header.vue'
import StepSparkline from '~/components/charts/step_sparkline.vue'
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
 * Population of a vivarium (docs/features/17-population.md,
 * docs/features/19-interface-redesign.md): a register of its current
 * inhabitants, fauna then flora, each a link to its page, with the last
 * change of its number and, on a wide screen, its small curve; then its
 * former inhabitants, folded. What is planned for them ("Planned") comes
 * first, and stands in a column on the right on a wide screen; it comes
 * back here. "New inhabitant" opens the window of the card and of the
 * first entry. A planned inhabitant
 * (docs/features/18-planned-inhabitants.md) is under "Planned" by its
 * arrivals and births, and under its group with its number planned.
 * Read-only on an archived vivarium.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  inhabitants: Data.Inhabitant.Variants['forRegister'][]
  plannedInhabitants: Data.Inhabitant[]
  formerInhabitants: Data.Inhabitant[]
  speciesSuggestions?: Data.SpeciesSuggestion[]
  planned: Data.AgendaItem[]
  today: string
}>()

const { t } = useI18n()
const { countLabel, lastChangeLabel, movementLabel } = usePopulation()
const { dateLabel } = useRoutine()
const { formatShortDate } = useDates()
const page = usePage()
const now = useNow()

/**
 * "Depuis le 3 oct.", then the last change of the number, on the line of
 * a current inhabitant.
 */
function currentSummary(inhabitant: Data.Inhabitant.Variants['forRegister']) {
  return {
    number: countLabel(inhabitant),
    since: inhabitant.firstAt
      ? t('population.since', { date: formatShortDate(inhabitant.firstAt) })
      : null,
    change: inhabitant.lastChange ? lastChangeLabel(inhabitant.lastChange) : null,
    points: inhabitant.points,
  }
}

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
    number:
      quantities.length > 0
        ? t('population.planned_count', { count: quantities.reduce((sum, one) => sum + one, 0) })
        : t('population.planned'),
    since: first
      ? first.dueOn
        ? t('population.planned_on', {
            movement: movementLabel(first.movement!),
            date: dateLabel(first.dueOn, isYearAway(first.dueOn, props.today)),
          })
        : t('population.planned_undated', { movement: movementLabel(first.movement!) })
      : null,
    change: null,
    points: [],
  }
}

const groups = computed(() =>
  (['fauna', 'flora'] as const)
    .map((group) => ({
      kind: group,
      current: props.inhabitants.filter(({ kind }) => kind === group).length,
      inhabitants: [
        ...props.inhabitants.map((one) => ({ ...one, ...currentSummary(one) })),
        ...props.plannedInhabitants.map((one) => ({ ...one, ...plannedSummary(one) })),
      ]
        .filter(({ kind }) => kind === group)
        .sort((one, other) => one.displayName.localeCompare(other.displayName, page.props.locale)),
    }))
    .filter(({ inhabitants }) => inhabitants.length > 0)
)

const creating = ref(false)
</script>

<template>
  <Head :title="t('population.title')" />
  <div class="flex flex-col gap-6">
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

    <div
      class="grid items-start gap-x-9 gap-y-6"
      :class="{ 'xl:grid-cols-[minmax(0,1fr)_18rem]': props.planned.length > 0 }"
    >
      <PlannedSection
        class="xl:col-start-2 xl:row-start-1"
        :items="props.planned"
        :vivarium="props.vivarium"
        :today="props.today"
        :return-to="{ from: 'population' }"
      />

      <div class="flex min-w-0 flex-col gap-6 xl:col-start-1 xl:row-start-1">
        <Empty v-if="groups.length === 0 && props.formerInhabitants.length === 0">
          <EmptyHeader>
            <EmptyMedia><Shrimp /></EmptyMedia>
            <EmptyTitle>{{ t('population.empty.title') }}</EmptyTitle>
            <EmptyDescription>{{ t('population.empty.description') }}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent v-if="!props.vivarium.isArchived">
            <Button variant="secondary" data-empty-action @click="creating = true">{{
              t('population.new')
            }}</Button>
          </EmptyContent>
        </Empty>

        <Card v-else-if="groups.length === 0" class="px-4 py-6 text-center text-base">
          <p class="text-muted-foreground" data-only-former>
            {{ t('population.empty.only_former') }}
          </p>
        </Card>

        <section
          v-for="group in groups"
          :key="group.kind"
          class="flex flex-col gap-2"
          :data-group="group.kind"
        >
          <h2 class="flex items-baseline gap-2.5 text-lg font-semibold">
            {{ t(`population.kinds.${group.kind}`) }}
            <span
              v-if="group.current > 0"
              class="text-sm font-normal text-muted-foreground tabular-nums"
              >{{ group.current }}</span
            >
          </h2>
          <Card class="@container gap-0 py-0 text-base">
            <ul class="divide-y">
              <li
                v-for="inhabitant in group.inhabitants"
                :key="inhabitant.id"
                :data-inhabitant="inhabitant.id"
              >
                <!-- The columns keep their width when they are empty: the lines stay aligned -->
                <Link
                  route="inhabitants.show"
                  :params="{ id: props.vivarium.id, inhabitantId: inhabitant.id }"
                  class="flex items-center gap-4 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  <div class="min-w-0 flex-1 @2xl:flex @2xl:items-center @2xl:gap-4">
                    <div class="flex min-w-0 flex-col @2xl:flex-1">
                      <span class="font-medium wrap-anywhere">{{ inhabitant.displayName }}</span>
                      <span
                        v-if="inhabitant.name || inhabitant.scientificName"
                        class="text-sm wrap-anywhere text-muted-foreground"
                      >
                        <template v-if="inhabitant.name">{{ inhabitant.species }}</template>
                        <template v-if="inhabitant.name && inhabitant.scientificName"> · </template>
                        <i v-if="inhabitant.scientificName">{{ inhabitant.scientificName }}</i>
                      </span>
                    </div>
                    <p class="text-sm text-muted-foreground @2xl:w-48 @2xl:shrink-0">
                      <span v-if="inhabitant.since" class="@2xl:block" data-since>{{
                        inhabitant.since
                      }}</span>
                      <template v-if="inhabitant.change">
                        <span class="@2xl:hidden" aria-hidden="true"> · </span>
                        <span class="@2xl:block" data-last-change>{{ inhabitant.change }}</span>
                      </template>
                    </p>
                  </div>
                  <span class="h-7 w-28 shrink-0 @max-lg:hidden">
                    <StepSparkline
                      v-if="inhabitant.points.length > 0"
                      class="size-full"
                      :points="inhabitant.points"
                      :end="now"
                      :counted="inhabitant.counted"
                    />
                  </span>
                  <span
                    class="shrink-0 text-right tabular-nums @lg:w-28"
                    :class="
                      inhabitant.planned
                        ? 'font-medium text-muted-foreground'
                        : 'text-2xl font-semibold'
                    "
                    data-count
                    >{{ inhabitant.number }}</span
                  >
                  <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </Card>
        </section>

        <Card v-if="props.formerInhabitants.length > 0" class="gap-0 py-0 text-base">
          <details class="group" :open="groups.length === 0" data-former>
            <summary
              class="flex min-h-13 cursor-pointer list-none items-center gap-2.5 px-4 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset [&::-webkit-details-marker]:hidden"
            >
              <ChevronDown
                class="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
                aria-hidden="true"
              />
              {{ t('population.former', { count: props.formerInhabitants.length }) }}
            </summary>
            <ul class="divide-y border-t">
              <li
                v-for="inhabitant in props.formerInhabitants"
                :key="inhabitant.id"
                :data-inhabitant="inhabitant.id"
              >
                <Link
                  route="inhabitants.show"
                  :params="{ id: props.vivarium.id, inhabitantId: inhabitant.id }"
                  class="flex items-center gap-4 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  <div class="flex min-w-0 flex-1 flex-col">
                    <span class="font-medium wrap-anywhere">{{ inhabitant.displayName }}</span>
                    <span class="text-sm text-muted-foreground">{{
                      inhabitant.departedAt
                        ? t('population.left_on', { date: formatShortDate(inhabitant.departedAt) })
                        : t('population.no_entries')
                    }}</span>
                  </div>
                  <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            </ul>
          </details>
        </Card>
      </div>
    </div>
  </div>
</template>
