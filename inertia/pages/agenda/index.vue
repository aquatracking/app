<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarDays, CalendarPlus, Fish, Plus } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import FloatingButton from '~/components/floating_button.vue'
import { useI18n } from '~/composables/use_i18n'
import { agendaSlicesShown, useLiveUpdates } from '~/composables/use_live_updates'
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
 * come back here; "Plan" starts with the choice of the vivarium.
 */
const props = defineProps<{
  vivariums: Data.Vivarium.Variants['forViewer'][]
  today: string
  agendaDue: Data.AgendaItem[]
  agendaDays: Data.AgendaDay[]
  agendaNext: number | null
  agendaEmpty: boolean
  agendaLimit: string
}>()

const { t } = useI18n()
const returnTo = { from: 'agenda' } as const

/**
 * What is due and the slices of the agenda shown, read again at once,
 * follow every change of the vivariums
 * (docs/features/16-live-updates.md).
 */
useLiveUpdates({
  props: () => ['agendaDue', 'agendaDays', 'agendaNext', 'agendaEmpty'],
  data: () => ({ slices: agendaSlicesShown(props) }),
})

const vivariumOf = (id: string) => props.vivariums.find((vivarium) => vivarium.id === id)!

const empty = computed(() => props.agendaEmpty)

const planning = ref(false)
const editing = ref<PlanEditing | null>(null)
function plan() {
  editing.value = null
  planning.value = true
}
function editItem(item: Data.AgendaItem) {
  editing.value = item.task
    ? { kind: 'recurring', template: item.task }
    : { kind: 'planned', template: item.entry! }
  planning.value = true
}

const completing = ref<Completing | null>(null)
function completeItem(item: Data.AgendaItem) {
  const vivarium = vivariumOf(item.vivarium.id)
  completing.value = item.task
    ? { kind: 'recurring', template: item.task, vivarium }
    : { kind: 'planned', template: item.entry!, vivarium }
}

const readingVivariumId = ref<string | null>(null)
const readingVivarium = computed(() =>
  readingVivariumId.value ? vivariumOf(readingVivariumId.value) : null
)
const readingOpen = computed({
  get: () => readingVivariumId.value !== null,
  set: (open) => {
    if (!open) readingVivariumId.value = null
  },
})
</script>

<template>
  <Head :title="t('navigation.agenda')" />
  <div class="flex flex-col gap-6" :class="{ 'pb-16 md:pb-0': props.vivariums.length > 0 }">
    <PageHeader :title="t('navigation.agenda')">
      <template v-if="props.vivariums.length > 0" #actions>
        <FloatingButton data-plan @click="plan">
          <CalendarPlus />{{ t('routine.plan') }}
        </FloatingButton>
      </template>
    </PageHeader>

    <Empty v-if="props.vivariums.length === 0" data-empty>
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
    <Empty v-else-if="empty" data-empty>
      <EmptyHeader>
        <EmptyMedia><CalendarDays /></EmptyMedia>
        <EmptyTitle>{{ t('routine.agenda.empty_title') }}</EmptyTitle>
        <EmptyDescription>{{ t('routine.agenda.global_empty_description') }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="secondary" as-child>
          <Link route="todo.index" :params="{ id: props.vivariums[0].id }">{{
            t('routine.title')
          }}</Link>
        </Button>
      </EmptyContent>
    </Empty>
    <AgendaView
      v-else
      :due="props.agendaDue"
      :days="props.agendaDays"
      :next="props.agendaNext"
      :limit="props.agendaLimit"
      global
      :return-to="returnTo"
      @done="completeItem"
      @edit="editItem"
      @reading="(id) => (readingVivariumId = id)"
    />

    <template v-if="props.vivariums.length > 0">
      <PlanDialog
        v-model:open="planning"
        :vivariums="props.vivariums"
        :today="props.today"
        :editing="editing"
        choose-vivarium
        :return-to="returnTo"
      />
      <CompleteDialog :completing="completing" :return-to="returnTo" @close="completing = null" />
      <AddDialog
        v-if="readingVivarium"
        v-model:open="readingOpen"
        :vivarium="readingVivarium"
        :qs="returnTo"
        without-trigger
      />
    </template>
  </div>
</template>
