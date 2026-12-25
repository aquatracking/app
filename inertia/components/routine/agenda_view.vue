<script setup lang="ts">
import { computed } from 'vue'
import { CircleCheck, Repeat } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import type { WindowReturn } from '~/composables/use_window_return'
import AgendaSheet, { type AgendaGroup } from '~/components/routine/agenda_sheet.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '~/components/ui/empty'

/**
 * The agenda (docs/features/19-interface-redesign.md, "Onglet Agenda"):
 * what is overdue and due today, the next 7 days that have a line,
 * "Later", with the next date only of each thing, then the planned
 * entries without date. The lines of the global agenda show their
 * vivarium.
 */
const props = defineProps<{
  today: string
  due: Data.AgendaItem[]
  week: Data.AgendaDay[]
  later: Data.AgendaDay[]
  undated: Data.AgendaItem[]
  global?: boolean
  returnTo: WindowReturn
}>()
const emit = defineEmits<{
  done: [item: Data.AgendaItem]
  edit: [item: Data.AgendaItem]
  reading: [item: Data.AgendaItem]
}>()

const { t } = useI18n()

const isOverdue = ({ task, entry }: Data.AgendaItem) => (task ?? entry)?.mark?.status === 'overdue'

const dueGroups = computed<AgendaGroup[]>(() => [
  { label: 'overdue', items: props.due.filter(isOverdue) },
  { date: props.today, items: props.due.filter((item) => !isOverdue(item)) },
])

const sections = computed(() =>
  [
    { key: 'week', groups: props.week as AgendaGroup[] },
    { key: 'later', groups: props.later as AgendaGroup[] },
    { key: 'undated', groups: [{ items: props.undated }] },
  ].filter(({ groups }) => groups.some(({ items }) => items.length > 0))
)

const hasProjection = computed(() =>
  props.week.some(({ items }) => items.some(({ kind }) => kind === 'projection'))
)
</script>

<template>
  <div class="flex flex-col gap-7">
    <section :aria-label="t('routine.agenda.due')" data-section="due">
      <Empty v-if="props.due.length === 0" data-nothing-due>
        <EmptyHeader>
          <EmptyMedia><CircleCheck /></EmptyMedia>
          <EmptyTitle>{{ t('routine.agenda.nothing_due') }}</EmptyTitle>
          <EmptyDescription>{{ t('routine.agenda.nothing_due_description') }}</EmptyDescription>
        </EmptyHeader>
      </Empty>
      <AgendaSheet
        v-else
        :groups="dueGroups"
        :today="props.today"
        :level="2"
        :with-vivarium="props.global"
        :return-to="props.returnTo"
        @done="(item) => emit('done', item)"
        @reading="(item) => emit('reading', item)"
        @edit="(item) => emit('edit', item)"
      />
    </section>

    <section
      v-for="section in sections"
      :key="section.key"
      class="flex flex-col gap-2"
      :aria-labelledby="`agenda-${section.key}`"
      :data-section="section.key"
    >
      <div class="flex flex-wrap items-baseline gap-x-2.5">
        <h2 :id="`agenda-${section.key}`" class="text-lg font-semibold">
          {{ t(`routine.agenda.${section.key}`) }}
        </h2>
        <p
          v-if="section.key === 'week' && hasProjection"
          class="text-sm text-muted-foreground"
          data-legend
        >
          <Repeat class="mr-1 inline size-3.5 align-[-0.125em]" aria-hidden="true" />{{
            t('routine.agenda.projection')
          }}
        </p>
        <p v-else-if="section.key === 'later'" class="text-sm text-muted-foreground">
          {{ t('routine.agenda.later_hint') }}
        </p>
      </div>
      <AgendaSheet
        :groups="section.groups"
        :today="props.today"
        :level="3"
        :with-vivarium="props.global"
        :return-to="props.returnTo"
        @done="(item) => emit('done', item)"
        @reading="(item) => emit('reading', item)"
        @edit="(item) => emit('edit', item)"
      />
    </section>
  </div>
</template>
