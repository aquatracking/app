<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Head } from '@inertiajs/vue3'
import { SlidersHorizontal } from '@lucide/vue'
import { urlFor } from '~/client'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Link } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useVivarium } from '~/composables/use_vivarium'
import { removeQueryParam } from '~/composables/use_query_param'
import { useLiveUpdates } from '~/composables/use_live_updates'
import PageHeader from '~/components/page_header.vue'
import VivariumTank from '~/components/vivariums/vivarium_tank.vue'
import VivariumSharing from '~/components/vivariums/vivarium_sharing.vue'
import MeasureTile from '~/components/charts/measure_tile.vue'
import AgendaRow from '~/components/routine/agenda_row.vue'
import PlanDialog, { type PlanEditing } from '~/components/routine/plan_dialog.vue'
import CompleteDialog, { type Completing } from '~/components/routine/complete_dialog.vue'
import AddButton from '~/components/add_button.vue'
import { agendaItemKey } from '~/composables/use_routine'
import { useAddWindow } from '~/composables/use_add_window'

defineOptions({ layout: AppLayout })

/**
 * Dashboard of a vivarium (docs/features/19-interface-redesign.md,
 * "Tableau de bord"): its tank seen from the front, on a cabinet with one
 * place per tracked measure (feature 07), its description and its sharing
 * below, with "Add" (a reading, feature 06, or an entry of the log,
 * feature 13) in the header. The places are lines, then a grid of two and
 * three columns. On desktop, what is due is on the right when there is
 * room for it beside two columns, else below, with the actions of the
 * "To do" page. The other pages of the vivarium are sections of the
 * sidebar (docs/ui.md).
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forDashboard']
  tiles: Data.Tile[]
  today: string
  agendaDue: Data.AgendaItem[]
}>()

const { t } = useI18n()
const { profileLabel, ageLabel, volumeLabel } = useVivarium()

const description = computed(() => {
  const { vivarium } = props
  return [
    profileLabel(vivarium),
    vivarium.volumeLiters !== null && volumeLabel(vivarium.volumeLiters),
    ageLabel(vivarium.startedOn),
  ]
    .filter(Boolean)
    .join(' · ')
})

/**
 * The tiles follow the measures of the vivarium, what is due every change,
 * the "Completes" field its log and routine
 * (docs/features/16-live-updates.md). Not on an archived vivarium,
 * read-only.
 */
useLiveUpdates({
  vivariumId: () => props.vivarium.id,
  enabled: () => !props.vivarium.isArchived,
  props: (topics) => (topics.has('measures') ? ['tiles', 'agendaDue'] : ['agendaDue']),
})

/**
 * The "Add" window of the layout. "?add=reading", from a line of the
 * "To do" list of the home page (docs/features/14-measure-schedule.md),
 * opens it on arrival, on a reading: read once mounted, so that SSR and
 * hydration match, and ignored on an archived vivarium. It is
 * removed from the URL as soon as it is read: a reload, or going back
 * after the reading is saved (the redirection adds an entry to the
 * history), does not open the window again.
 */
const { openAdd } = useAddWindow()
onMounted(() => {
  const add = new URLSearchParams(window.location.search).get('add')
  if (add === null) return
  removeQueryParam('add', () => {
    if (add === 'reading') openAdd({ choice: 'reading' })
  })
})

const planning = ref(false)
const editing = ref<PlanEditing | null>(null)
function edit({ task, entry }: Data.AgendaItem) {
  if (task) editing.value = { kind: 'recurring', template: task }
  else if (entry) editing.value = { kind: 'planned', template: entry }
  else return
  planning.value = true
}

const completing = ref<Completing | null>(null)
function complete({ task, entry }: Data.AgendaItem) {
  const { vivarium } = props
  if (task) completing.value = { kind: 'recurring', template: task, vivarium }
  else if (entry) completing.value = { kind: 'planned', template: entry, vivarium }
}
</script>

<template>
  <Head :title="props.vivarium.name" />
  <PageHeader :title="props.vivarium.name" :description="description" mobile-title-hidden>
    <template v-if="!props.vivarium.isArchived" #actions><AddButton /></template>
  </PageHeader>
  <div class="grid items-start gap-x-9 gap-y-6 xl:-mt-2 xl:grid-cols-[minmax(0,1fr)_18rem]">
    <div class="max-md:-mt-2">
      <Link
        :href="urlFor('photos.index', { id: props.vivarium.id })"
        :aria-label="t('photos.see_all')"
        class="block rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <VivariumTank :vivarium="props.vivarium" size="large" />
      </Link>
      <div class="cabinet overflow-hidden">
        <!-- One pixel wider and higher than the cabinet, which hides the last rules -->
        <div
          v-if="props.tiles.length > 0"
          class="-mr-px -mb-px lg:grid lg:grid-cols-2 min-[85rem]:grid-cols-3"
          data-tiles
        >
          <MeasureTile
            v-for="tile in props.tiles"
            :key="tile.measureType.code"
            :vivarium-id="props.vivarium.id"
            :tile="tile"
          />
        </div>
        <div v-else class="flex flex-col items-center px-4 py-9 text-center text-balance">
          <SlidersHorizontal
            class="mb-2.5 size-7 text-muted-foreground"
            stroke-width="1.5"
            aria-hidden="true"
          />
          <h2 class="font-semibold">{{ t('charts.tiles.no_tracked') }}</h2>
          <template v-if="props.vivarium.isOwner && !props.vivarium.isArchived">
            <p class="text-muted-foreground">{{ t('charts.tiles.no_tracked_description') }}</p>
            <Button variant="secondary" as-child class="mt-4.5">
              <Link route="tracked_measures.index" :params="{ id: props.vivarium.id }">{{
                t('charts.tiles.add_tracked')
              }}</Link>
            </Button>
          </template>
        </div>
      </div>
      <div class="flex flex-col gap-1 pt-3.5 text-sm text-muted-foreground empty:hidden">
        <p v-if="props.vivarium.description" class="wrap-anywhere whitespace-pre-line">
          {{ props.vivarium.description }}
        </p>
        <VivariumSharing :vivarium="props.vivarium" />
      </div>
    </div>

    <section class="max-md:hidden" aria-labelledby="due-title" data-due>
      <div class="flex h-11 items-center justify-between gap-2">
        <h2 id="due-title" class="text-lg font-semibold" data-rows-title>
          {{ t('routine.agenda.due') }}
        </h2>
        <Link
          route="todo.index"
          :params="{ id: props.vivarium.id }"
          class="-mr-2 flex h-11 items-center rounded-lg px-2 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >{{ t('routine.dashboard.see_all') }}</Link
        >
      </div>
      <p v-if="props.vivarium.isArchived" class="text-muted-foreground" data-archived>
        {{ t('routine.agenda.archived') }}
      </p>
      <p v-else-if="props.agendaDue.length === 0" class="text-muted-foreground" data-nothing-due>
        {{ t('routine.dashboard.nothing_due') }}
      </p>
      <ul v-else class="divide-y">
        <AgendaRow
          v-for="item in props.agendaDue"
          :key="agendaItemKey(item)"
          :item="item"
          compact
          :return-to="{ from: 'dashboard' }"
          @done="complete(item)"
          @reading="openAdd({ choice: 'reading' })"
          @edit="edit(item)"
        />
      </ul>
    </section>
  </div>

  <template v-if="!props.vivarium.isArchived">
    <PlanDialog
      v-model:open="planning"
      :today="props.today"
      :editing="editing"
      :return-to="{ from: 'dashboard' }"
    />
    <CompleteDialog
      :completing="completing"
      :return-to="{ from: 'dashboard' }"
      @close="completing = null"
    />
  </template>
</template>
