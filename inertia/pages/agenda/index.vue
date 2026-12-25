<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarDays, Fish, Plus } from '@lucide/vue'
import { Head, usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useLiveUpdates } from '~/composables/use_live_updates'
import PageHeader from '~/components/page_header.vue'
import AddDialog from '~/components/log_entries/add_dialog.vue'
import AgendaView from '~/components/routine/agenda_view.vue'
import PlanDialog, { type PlanEditing } from '~/components/routine/plan_dialog.vue'
import CompleteDialog, { type Completing } from '~/components/routine/complete_dialog.vue'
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
 * The global agenda (docs/features/15-routine.md, "Agenda global"): the
 * agenda of all the vivariums in service the user owns or is a member
 * of, each line with its vivarium. "Done", "Reading" and the "⋯" menu act
 * on the vivarium of the line, with the windows of its "To do" page, and
 * come back here. Planning is done from the "To do" page of a vivarium.
 */
const props = defineProps<{
  today: string
  agendaDue: Data.AgendaItem[]
  agendaWeek: Data.AgendaDay[]
  agendaLater: Data.AgendaDay[]
  agendaUndated: Data.AgendaItem[]
  agendaEmpty: boolean
}>()

const { t } = useI18n()
const page = usePage()
const returnTo = { from: 'agenda' } as const

/**
 * The first vivarium in service, the one the empty agenda sends to.
 */
const firstVivarium = computed(() => page.props.navigationVivariums?.[0])

/**
 * The agenda, read again at once with the date of today, follows every change of the vivariums
 * (docs/features/16-live-updates.md).
 */
useLiveUpdates({
  props: () => ['today', 'agendaDue', 'agendaWeek', 'agendaLater', 'agendaUndated', 'agendaEmpty'],
})

const planning = ref(false)
const editing = ref<PlanEditing | null>(null)
function editItem(item: Data.AgendaItem) {
  editing.value = item.task
    ? { kind: 'recurring', template: item.task }
    : { kind: 'planned', template: item.entry! }
  planning.value = true
}

const completing = ref<Completing | null>(null)
function completeItem(item: Data.AgendaItem) {
  completing.value = item.task
    ? { kind: 'recurring', template: item.task, vivarium: item.vivarium }
    : { kind: 'planned', template: item.entry!, vivarium: item.vivarium }
}

const readingVivarium = ref<Data.AgendaItem['vivarium'] | null>(null)
const readingOpen = computed({
  get: () => readingVivarium.value !== null,
  set: (open) => {
    if (!open) readingVivarium.value = null
  },
})
</script>

<template>
  <Head :title="t('navigation.agenda')" />
  <div class="flex flex-col gap-6">
    <PageHeader :title="t('navigation.agenda')" />

    <Empty v-if="!firstVivarium" data-empty>
      <EmptyHeader>
        <EmptyMedia><Fish /></EmptyMedia>
        <EmptyTitle>{{ t('vivariums.empty.title') }}</EmptyTitle>
        <EmptyDescription>{{ t('vivariums.empty.description') }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button as-child>
          <Link route="vivariums.create"><Plus />{{ t('vivariums.empty.action') }}</Link>
        </Button>
      </EmptyContent>
    </Empty>
    <Empty v-else-if="props.agendaEmpty" data-empty>
      <EmptyHeader>
        <EmptyMedia><CalendarDays /></EmptyMedia>
        <EmptyTitle>{{ t('routine.agenda.empty_title') }}</EmptyTitle>
        <EmptyDescription>{{ t('routine.agenda.global_empty_description') }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="secondary" as-child>
          <Link route="todo.index" :params="{ id: firstVivarium.id }">{{
            t('routine.title')
          }}</Link>
        </Button>
      </EmptyContent>
    </Empty>
    <AgendaView
      v-else
      :today="props.today"
      :due="props.agendaDue"
      :week="props.agendaWeek"
      :later="props.agendaLater"
      :undated="props.agendaUndated"
      global
      :return-to="returnTo"
      @done="completeItem"
      @edit="editItem"
      @reading="({ vivarium }) => (readingVivarium = vivarium)"
    />

    <template v-if="firstVivarium">
      <PlanDialog
        v-model:open="planning"
        :today="props.today"
        :editing="editing"
        :return-to="returnTo"
      />
      <CompleteDialog :completing="completing" :return-to="returnTo" @close="completing = null" />
      <AddDialog
        v-if="readingVivarium"
        v-model:open="readingOpen"
        :vivarium="readingVivarium"
        :return-to="returnTo"
      />
    </template>
  </div>
</template>
