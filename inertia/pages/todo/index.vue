<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarPlus, ListTodo } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { agendaSlicesShown, logFormLiveProps, useLiveUpdates } from '~/composables/use_live_updates'
import PageHeader from '~/components/page_header.vue'
import { Tabs, TabsList, TabsTrigger } from '~/components/ui/tabs'
import AddDialog from '~/components/log_entries/add_dialog.vue'
import RoutineRow from '~/components/routine/routine_row.vue'
import AgendaView from '~/components/routine/agenda_view.vue'
import PlanDialog, { type PlanEditing } from '~/components/routine/plan_dialog.vue'
import CompleteDialog, { type Completing } from '~/components/routine/complete_dialog.vue'
import type { RoutineReturn } from '~/composables/use_routine'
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
 * The "To do" page of a vivarium (docs/features/15-routine.md): three
 * views of its routine, one tab each, in the URL ("?tab="): the agenda,
 * by default, the recurring tasks ("Routine") and the planned entries
 * ("Planned"). "Plan" creates a task or a planned entry, "Done" creates
 * the log entry that completes one, "Reading" opens the "Add" window on
 * a reading; each goes back to this page, on its tab. Read-only on an
 * archived vivarium, without due date.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forDashboard']
  tab: 'agenda' | 'routine' | 'planned'
  today: string
  recurringTasks: Data.RecurringTask[]
  plannedEntries: Data.PlannedEntry[]
  agendaDue: Data.AgendaItem[]
  agendaDays: Data.AgendaDay[]
  agendaNext: number | null
  agendaEmpty: boolean
  agendaLimit: string
  readingFields: Data.MeasureTypeDefinition[]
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

const archived = computed(() => props.vivarium.isArchived)

/**
 * The tab shown follows every change of the vivarium: what is due and
 * the slices of the agenda shown, read again at once, or the list of
 * the tab; the "Completes" field follows its log and routine
 * (docs/features/16-live-updates.md). Not on an archived vivarium.
 */
useLiveUpdates({
  vivariumId: () => props.vivarium.id,
  enabled: () => !archived.value,
  props: (topics) => [
    ...(props.tab === 'agenda'
      ? ['agendaDue', 'agendaDays', 'agendaNext', 'agendaEmpty', 'recurringTasks', 'plannedEntries']
      : [props.tab === 'routine' ? 'recurringTasks' : 'plannedEntries']),
    ...logFormLiveProps(topics, props),
  ],
  data: () => (props.tab === 'agenda' ? { slices: agendaSlicesShown(props) } : {}),
})
const returnTo = computed<RoutineReturn>(() => ({ from: 'todo', tab: props.tab }))

const inProgress = computed(() => props.recurringTasks.filter(({ ended }) => !ended))
const ended = computed(() => props.recurringTasks.filter((task) => task.ended))
const dated = computed(() => props.plannedEntries.filter(({ dueOn }) => dueOn !== null))
const undated = computed(() => props.plannedEntries.filter(({ dueOn }) => dueOn === null))

/**
 * The agenda is empty without task, planned entry nor tracked measure
 * due or coming up.
 */
const emptyAgenda = computed(
  () => props.recurringTasks.length === 0 && props.plannedEntries.length === 0 && props.agendaEmpty
)

const planVivariums = computed(() => [
  {
    id: props.vivarium.id,
    name: props.vivarium.name,
    categoryCodes: props.logCategories.map(({ code }) => code),
  },
])

const planning = ref(false)
const editing = ref<PlanEditing | null>(null)
function plan() {
  editing.value = null
  planning.value = true
}
function edit(value: PlanEditing) {
  editing.value = value
  planning.value = true
}
function editItem(item: Data.AgendaItem) {
  if (item.task) edit({ kind: 'recurring', template: item.task })
  else if (item.entry) edit({ kind: 'planned', template: item.entry })
}

const completing = ref<Completing | null>(null)
function complete(kind: 'recurring' | 'planned', template: Completing['template']) {
  completing.value = { kind, template, vivarium: props.vivarium }
}
function completeItem(item: Data.AgendaItem) {
  if (item.task) complete('recurring', item.task)
  else if (item.entry) complete('planned', item.entry)
}

const reading = ref(false)
</script>

<template>
  <Head :title="t('routine.title')" />
  <!-- On mobile, room for the floating "Plan" button at the end of the page -->
  <div class="flex flex-col gap-6" :class="{ 'pb-16 md:pb-0': !archived }">
    <PageHeader :title="t('routine.title')">
      <template v-if="!archived" #actions>
        <Button
          class="fixed right-4 bottom-4 z-40 h-12 rounded-full px-5 shadow-lg md:static md:h-8 md:rounded-lg md:px-2.5 md:shadow-none"
          data-plan
          @click="plan"
        >
          <CalendarPlus />{{ t('routine.plan') }}
        </Button>
      </template>
    </PageHeader>

    <Tabs :model-value="props.tab">
      <TabsList :aria-label="t('routine.tabs.label')">
        <TabsTrigger value="agenda" as-child>
          <Link route="todo.index" :params="{ id: props.vivarium.id }">{{
            t('routine.tabs.agenda')
          }}</Link>
        </TabsTrigger>
        <TabsTrigger value="routine" as-child>
          <Link route="todo.index" :params="{ id: props.vivarium.id }" :qs="{ tab: 'routine' }"
            >{{ t('routine.tabs.routine') }}
            <span class="text-muted-foreground">{{ props.recurringTasks.length }}</span></Link
          >
        </TabsTrigger>
        <TabsTrigger value="planned" as-child>
          <Link route="todo.index" :params="{ id: props.vivarium.id }" :qs="{ tab: 'planned' }"
            >{{ t('routine.tabs.planned') }}
            <span class="text-muted-foreground">{{ props.plannedEntries.length }}</span></Link
          >
        </TabsTrigger>
      </TabsList>
    </Tabs>

    <template v-if="props.tab === 'agenda'">
      <p v-if="archived" class="text-sm text-muted-foreground" data-archived>
        {{ t('routine.agenda.archived') }}
      </p>
      <Empty v-else-if="emptyAgenda" class="border border-dashed" data-empty>
        <EmptyHeader>
          <EmptyMedia variant="icon"><ListTodo /></EmptyMedia>
          <EmptyTitle>{{ t('routine.agenda.empty_title') }}</EmptyTitle>
          <EmptyDescription>{{ t('routine.agenda.empty_description') }}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" size="sm" data-empty-action @click="plan">{{
            t('routine.plan')
          }}</Button>
        </EmptyContent>
      </Empty>
      <AgendaView
        v-else
        :due="props.agendaDue"
        :days="props.agendaDays"
        :next="props.agendaNext"
        :limit="props.agendaLimit"
        :return-to="returnTo"
        @done="completeItem"
        @edit="editItem"
        @reading="reading = true"
      />
    </template>

    <template v-else-if="props.tab === 'routine'">
      <p class="text-sm text-muted-foreground">{{ t('routine.routine_hint') }}</p>
      <Empty v-if="props.recurringTasks.length === 0" class="border border-dashed" data-empty>
        <EmptyHeader>
          <EmptyDescription>{{ t('routine.routine.empty') }}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent v-if="!archived">
          <Button variant="outline" size="sm" data-empty-action @click="plan">{{
            t('routine.plan')
          }}</Button>
        </EmptyContent>
      </Empty>
      <ul v-if="inProgress.length > 0" class="divide-y rounded-lg border">
        <RoutineRow
          v-for="task in inProgress"
          :key="task.id"
          kind="recurring"
          :task="task"
          with-last-done
          full-instructions
          :read-only="archived"
          :return-to="returnTo"
          @done="complete('recurring', task)"
          @edit="edit({ kind: 'recurring', template: task })"
        />
      </ul>
      <section v-if="ended.length > 0" class="flex flex-col gap-2" data-section="ended">
        <h2 class="text-sm font-semibold">{{ t('routine.routine.ended') }}</h2>
        <ul class="divide-y rounded-lg border">
          <RoutineRow
            v-for="task in ended"
            :key="task.id"
            kind="recurring"
            :task="task"
            with-last-done
            full-instructions
            :read-only="archived"
            :return-to="returnTo"
            @edit="edit({ kind: 'recurring', template: task })"
          />
        </ul>
      </section>
    </template>

    <template v-else>
      <Empty v-if="props.plannedEntries.length === 0" class="border border-dashed" data-empty>
        <EmptyHeader>
          <EmptyDescription>{{ t('routine.planned.empty') }}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent v-if="!archived">
          <Button variant="outline" size="sm" data-empty-action @click="plan">{{
            t('routine.plan')
          }}</Button>
        </EmptyContent>
      </Empty>
      <section
        v-for="group in [
          { key: 'dated', entries: dated },
          { key: 'undated', entries: undated },
        ].filter(({ entries }) => entries.length > 0)"
        :key="group.key"
        class="flex flex-col gap-2"
        :data-section="group.key"
      >
        <h2 class="text-sm font-semibold">{{ t(`routine.planned.${group.key}`) }}</h2>
        <ul class="divide-y rounded-lg border">
          <RoutineRow
            v-for="entry in group.entries"
            :key="entry.id"
            kind="planned"
            :entry="entry"
            full-instructions
            :read-only="archived"
            :return-to="returnTo"
            @done="complete('planned', entry)"
            @edit="edit({ kind: 'planned', template: entry })"
          />
        </ul>
      </section>
    </template>

    <template v-if="!archived">
      <PlanDialog
        v-model:open="planning"
        :vivariums="planVivariums"
        :categories="props.logCategories"
        :dose-units="props.doseUnits"
        :recurrence-options="props.recurrenceOptions"
        :today="props.today"
        :editing="editing"
        :product-suggestions="props.productSuggestions"
        :task-suggestions="props.taskSuggestions"
        :return-to="returnTo"
      />
      <CompleteDialog
        :completing="completing"
        :categories="props.logCategories"
        :dose-units="props.doseUnits"
        :product-suggestions="props.productSuggestions"
        :task-suggestions="props.taskSuggestions"
        :return-to="returnTo"
        @close="completing = null"
      />
      <AddDialog
        v-model:open="reading"
        :vivarium="props.vivarium"
        :reading-fields="props.readingFields"
        :categories="props.logCategories"
        :dose-units="props.doseUnits"
        :qs="props.tab === 'agenda' ? { from: 'todo' } : { from: 'todo', tab: props.tab }"
        :product-suggestions="props.productSuggestions"
        :task-suggestions="props.taskSuggestions"
        without-trigger
      />
    </template>
  </div>
</template>
