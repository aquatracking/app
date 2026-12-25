<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarDays, Repeat } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import AddButton from '~/components/add_button.vue'
import { useAddWindow } from '~/composables/use_add_window'
import { useI18n } from '~/composables/use_i18n'
import { useLiveUpdates } from '~/composables/use_live_updates'
import PageHeader from '~/components/page_header.vue'
import { Tabs, TabsList, TabsTrigger } from '~/components/ui/tabs'
import AgendaSheet, { type AgendaGroup } from '~/components/routine/agenda_sheet.vue'
import AgendaView from '~/components/routine/agenda_view.vue'
import PlanDialog, { type PlanEditing } from '~/components/routine/plan_dialog.vue'
import CompleteDialog, { type Completing } from '~/components/routine/complete_dialog.vue'
import type { WindowReturn } from '~/composables/use_window_return'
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
 * ("Planned"). "Done" creates the log entry that completes one,
 * "Reading" and the empty lists open the "Add" window, on a reading or
 * on a plan; each goes back to this page, on its tab. Read-only on an
 * archived vivarium, without due date.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forDashboard']
  tab: 'agenda' | 'routine' | 'planned'
  today: string
  recurringTasks: Data.RecurringTask[]
  plannedEntries: Data.PlannedEntry[]
  agendaDue: Data.AgendaItem[]
  agendaWeek: Data.AgendaDay[]
  agendaLater: Data.AgendaDay[]
  agendaUndated: Data.AgendaItem[]
  agendaEmpty: boolean
}>()

const { t } = useI18n()

const archived = computed(() => props.vivarium.isArchived)

/**
 * The tab shown follows every change of the vivarium, with the date of
 * today that places its lines: the agenda, read again at once, or the list of the tab; the "Completes" field follows its log and routine
 * (docs/features/16-live-updates.md). Not on an archived vivarium.
 */
useLiveUpdates({
  vivariumId: () => props.vivarium.id,
  enabled: () => !archived.value,
  props: () =>
    props.tab === 'agenda'
      ? [
          'today',
          'agendaDue',
          'agendaWeek',
          'agendaLater',
          'agendaUndated',
          'agendaEmpty',
          'recurringTasks',
          'plannedEntries',
        ]
      : ['today', props.tab === 'routine' ? 'recurringTasks' : 'plannedEntries'],
})
const returnTo = computed<WindowReturn>(() => ({ from: 'todo', tab: props.tab }))

function taskItem(task: Data.RecurringTask): Data.AgendaItem {
  const { vivarium } = props
  return { kind: 'recurring', vivarium, task, entry: null, measure: null, codes: null }
}
function entryItem(entry: Data.PlannedEntry): Data.AgendaItem {
  const { vivarium } = props
  return { kind: 'planned', vivarium, task: null, entry, measure: null, codes: null }
}

/**
 * What is overdue, then one group per date, then what has none.
 */
function groupByDate(items: Data.AgendaItem[], undatedLabel?: 'undated'): AgendaGroup[] {
  const overdue: Data.AgendaItem[] = []
  const undated: Data.AgendaItem[] = []
  const byDate = new Map<string, Data.AgendaItem[]>()
  for (const item of items) {
    const { mark, dueOn } = (item.task ?? item.entry)!
    if (mark?.status === 'overdue') overdue.push(item)
    else if (dueOn) byDate.set(dueOn, [...(byDate.get(dueOn) ?? []), item])
    else undated.push(item)
  }
  return [
    { label: 'overdue', items: overdue },
    ...[...byDate.keys()].sort().map((date) => ({ date, items: byDate.get(date)! })),
    { label: undatedLabel, items: undated },
  ]
}

/**
 * On an archived vivarium, one list by title, the ended tasks included.
 */
const inProgressGroups = computed(() =>
  archived.value
    ? [{ items: props.recurringTasks.map(taskItem) }]
    : groupByDate(props.recurringTasks.filter(({ ended }) => !ended).map(taskItem))
)
const ended = computed(() =>
  archived.value ? [] : props.recurringTasks.filter((task) => task.ended).map(taskItem)
)
const plannedGroups = computed(() => groupByDate(props.plannedEntries.map(entryItem), 'undated'))

const planning = ref(false)
const editing = ref<PlanEditing | null>(null)
function edit(item: Data.AgendaItem) {
  editing.value = item.task
    ? { kind: 'recurring', template: item.task }
    : { kind: 'planned', template: item.entry! }
  planning.value = true
}

const completing = ref<Completing | null>(null)
function complete(item: Data.AgendaItem) {
  const { vivarium } = props
  completing.value = item.task
    ? { kind: 'recurring', template: item.task, vivarium }
    : { kind: 'planned', template: item.entry!, vivarium }
}

const { openAdd } = useAddWindow()
</script>

<template>
  <Head :title="t('routine.title')" />
  <div class="flex flex-col gap-6">
    <PageHeader :title="t('routine.title')">
      <template v-if="!archived" #actions><AddButton /></template>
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
            <span class="font-normal">{{ props.recurringTasks.length }}</span></Link
          >
        </TabsTrigger>
        <TabsTrigger value="planned" as-child>
          <Link route="todo.index" :params="{ id: props.vivarium.id }" :qs="{ tab: 'planned' }"
            >{{ t('routine.tabs.planned') }}
            <span class="font-normal">{{ props.plannedEntries.length }}</span></Link
          >
        </TabsTrigger>
      </TabsList>
    </Tabs>

    <template v-if="props.tab === 'agenda'">
      <p v-if="archived" class="text-sm text-muted-foreground" data-archived>
        {{ t('routine.agenda.archived') }}
      </p>
      <Empty v-else-if="props.agendaEmpty" data-empty>
        <EmptyHeader>
          <EmptyMedia><CalendarDays /></EmptyMedia>
          <EmptyTitle>{{ t('routine.agenda.empty_title') }}</EmptyTitle>
          <EmptyDescription>{{ t('routine.agenda.empty_description') }}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="secondary" data-empty-action @click="openAdd({ choice: 'plan' })">{{
            t('routine.plan')
          }}</Button>
        </EmptyContent>
      </Empty>
      <AgendaView
        v-else
        :today="props.today"
        :due="props.agendaDue"
        :week="props.agendaWeek"
        :later="props.agendaLater"
        :undated="props.agendaUndated"
        :return-to="returnTo"
        @done="complete"
        @edit="edit"
        @reading="openAdd({ choice: 'reading' })"
      />
    </template>

    <template v-else-if="props.tab === 'routine'">
      <p class="text-sm text-muted-foreground">{{ t('routine.routine_hint') }}</p>
      <Empty v-if="props.recurringTasks.length === 0" data-empty>
        <EmptyHeader>
          <EmptyMedia><Repeat /></EmptyMedia>
          <EmptyTitle>{{ t('routine.routine.empty') }}</EmptyTitle>
        </EmptyHeader>
        <EmptyContent v-if="!archived">
          <Button variant="secondary" data-empty-action @click="openAdd({ choice: 'plan' })">{{
            t('routine.plan')
          }}</Button>
        </EmptyContent>
      </Empty>
      <AgendaSheet
        v-if="inProgressGroups.some(({ items }) => items.length > 0)"
        :groups="inProgressGroups"
        :today="props.today"
        :level="2"
        tab="routine"
        :read-only="archived"
        :return-to="returnTo"
        @edit="edit"
      />
      <section
        v-if="ended.length > 0"
        class="mt-1 flex flex-col gap-2"
        aria-labelledby="routine-ended"
        data-section="ended"
      >
        <h2 id="routine-ended" class="text-lg font-semibold">{{ t('routine.routine.ended') }}</h2>
        <AgendaSheet
          :groups="[{ items: ended }]"
          :today="props.today"
          :level="3"
          tab="routine"
          :return-to="returnTo"
          @edit="edit"
        />
      </section>
    </template>

    <template v-else>
      <Empty v-if="props.plannedEntries.length === 0" data-empty>
        <EmptyHeader>
          <EmptyMedia><CalendarDays /></EmptyMedia>
          <EmptyTitle>{{ t('routine.planned.empty') }}</EmptyTitle>
        </EmptyHeader>
        <EmptyContent v-if="!archived">
          <Button variant="secondary" data-empty-action @click="openAdd({ choice: 'plan' })">{{
            t('routine.plan')
          }}</Button>
        </EmptyContent>
      </Empty>
      <AgendaSheet
        v-else
        :groups="plannedGroups"
        :today="archived ? null : props.today"
        :level="2"
        tab="planned"
        :read-only="archived"
        :return-to="returnTo"
        @done="complete"
        @edit="edit"
      />
    </template>

    <template v-if="!archived">
      <PlanDialog
        v-model:open="planning"
        :today="props.today"
        :editing="editing"
        :return-to="returnTo"
      />
      <CompleteDialog :completing="completing" :return-to="returnTo" @close="completing = null" />
    </template>
  </div>
</template>
