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
import { removeQueryParam } from '~/composables/use_query_param'
import { useLiveUpdates } from '~/composables/use_live_updates'
import PageHeader from '~/components/page_header.vue'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'
import VivariumSharing from '~/components/vivariums/vivarium_sharing.vue'
import MeasureTile from '~/components/charts/measure_tile.vue'
import RoutineRow from '~/components/routine/routine_row.vue'
import MeasureRow from '~/components/routine/measure_row.vue'
import PlanDialog, { type PlanEditing } from '~/components/routine/plan_dialog.vue'
import CompleteDialog, { type Completing } from '~/components/routine/complete_dialog.vue'
import AddButton from '~/components/add_button.vue'
import { useAddWindow } from '~/composables/use_add_window'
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
 * On desktop, what is due follows, with the actions of the "To do" page
 * (docs/features/19-interface-redesign.md, "Tableau de bord"). The
 * other pages of the vivarium are sections of the sidebar
 * (docs/ui.md).
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forDashboard']
  tiles: Data.Tile[]
  today: string
  agendaDue: Data.AgendaItem[]
}>()

const { t } = useI18n()
const { profileLabel, ageLabel, volumeLabel } = useVivarium()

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
  <div class="flex flex-col gap-8">
    <div class="grid items-start gap-6 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <div class="overflow-hidden rounded-xl border">
        <VivariumPicture :vivarium="props.vivarium" />
      </div>
      <PageHeader
        :title="props.vivarium.name"
        :description="profileLabel(props.vivarium)"
        mobile-title-hidden
      >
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
        <template v-if="!props.vivarium.isArchived" #actions><AddButton /></template>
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
    <Empty v-else>
      <EmptyHeader>
        <EmptyMedia><ListChecks /></EmptyMedia>
        <EmptyDescription>{{ t('charts.tiles.no_tracked') }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent v-if="props.vivarium.isOwner && !props.vivarium.isArchived">
        <Button variant="secondary" as-child>
          <Link route="tracked_measures.index" :params="{ id: props.vivarium.id }">{{
            t('charts.tiles.add_tracked')
          }}</Link>
        </Button>
      </EmptyContent>
    </Empty>

    <section class="flex flex-col gap-2 max-md:hidden" aria-labelledby="due-title" data-due>
      <div class="flex items-center justify-between gap-2">
        <h2 id="due-title" class="text-sm font-semibold">{{ t('routine.agenda.due') }}</h2>
        <Button variant="ghost" as-child>
          <Link route="todo.index" :params="{ id: props.vivarium.id }">{{
            t('routine.dashboard.see_all')
          }}</Link>
        </Button>
      </div>
      <p v-if="props.vivarium.isArchived" class="text-sm text-muted-foreground" data-archived>
        {{ t('routine.agenda.archived') }}
      </p>
      <p
        v-else-if="props.agendaDue.length === 0"
        class="text-sm text-muted-foreground"
        data-nothing-due
      >
        {{ t('routine.dashboard.nothing_due') }}
      </p>
      <ul v-else class="divide-y rounded-lg border">
        <template
          v-for="item in props.agendaDue"
          :key="item.task?.id ?? item.entry?.id ?? item.measure?.code"
        >
          <MeasureRow
            v-if="item.kind === 'measure' && item.measure"
            :measure="item.measure"
            @reading="openAdd({ choice: 'reading' })"
          />
          <RoutineRow
            v-else-if="item.kind === 'recurring' || item.kind === 'planned'"
            :kind="item.kind"
            :task="item.task"
            :entry="item.entry"
            :return-to="{ from: 'dashboard' }"
            @done="complete(item)"
            @edit="edit(item)"
          />
        </template>
      </ul>
    </section>

    <template v-if="!props.vivarium.isArchived">
      <PlanDialog
        v-model:open="planning"
        :vivariums="[props.vivarium]"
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
  </div>
</template>
