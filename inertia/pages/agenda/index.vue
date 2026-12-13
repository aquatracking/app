<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarDays, CalendarPlus, Fish, Plus } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { agendaSlicesShown, logFormLiveProps, useLiveUpdates } from '~/composables/use_live_updates'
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
 * come back here; "Plan" starts with the choice of the vivarium. The
 * suggestions of the log are read for the vivarium of the open window
 * ("?vivarium=").
 */
const props = defineProps<{
  vivariums: Data.Vivarium.Variants['forAgenda'][]
  today: string
  agendaDue: Data.AgendaItem[]
  agendaDays: Data.AgendaDay[]
  agendaNext: number | null
  agendaEmpty: boolean
  agendaLimit: string
  measureTypes: Data.MeasureTypeDefinition[]
  logCategories: Data.LogCategory[]
  doseUnits: string[]
  recurrenceOptions: {
    frequencies: string[]
    maxIntervals: Record<string, number>
    monthWeeks: number[]
    weekdays: number[]
  }
  suggestionsVivariumId?: string | null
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
const returnTo = { from: 'agenda' } as const

/**
 * What is due and the slices of the agenda shown, read again at once,
 * follow every change of the vivariums, the "Completes" field their log
 * and routine (docs/features/16-live-updates.md). The product
 * suggestions are those of the vivarium they were read for.
 */
useLiveUpdates({
  props: (topics) => {
    const form = logFormLiveProps(topics, props)
    return [
      'agendaDue',
      'agendaDays',
      'agendaNext',
      'agendaEmpty',
      ...form,
      ...(form.includes('productSuggestions') ? ['suggestionsVivariumId'] : []),
    ]
  },
  data: () => ({
    slices: agendaSlicesShown(props),
    ...(props.suggestionsVivariumId ? { vivarium: props.suggestionsVivariumId } : {}),
  }),
})

const vivariumOf = (id: string) => props.vivariums.find((vivarium) => vivarium.id === id)!
const categoriesOf = (vivarium: Data.Vivarium.Variants['forAgenda']) =>
  props.logCategories.filter(({ code }) => vivarium.categoryCodes.includes(code))
/**
 * The fields of a reading of a vivarium, in the order of its tracked
 * measures: the types are those of all the vivariums, in another order.
 */
const readingFieldsOf = (vivarium: Data.Vivarium.Variants['forAgenda']) =>
  vivarium.readingCodes.flatMap((code) => props.measureTypes.filter((type) => type.code === code))

/**
 * The suggestions of products, when read for this vivarium: otherwise
 * the form reads them.
 */
function productSuggestionsFor(vivariumId: string) {
  return props.suggestionsVivariumId === vivariumId ? props.productSuggestions : undefined
}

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
const completingVivarium = computed(() =>
  completing.value ? vivariumOf(completing.value.vivarium.id) : null
)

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
        <Button
          class="fixed right-4 bottom-4 z-40 h-12 rounded-full px-5 shadow-lg md:static md:h-8 md:rounded-lg md:px-2.5 md:shadow-none"
          data-plan
          @click="plan"
        >
          <CalendarPlus />{{ t('routine.plan') }}
        </Button>
      </template>
    </PageHeader>

    <Empty v-if="props.vivariums.length === 0" class="border border-dashed" data-empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><Fish /></EmptyMedia>
        <EmptyTitle>{{ t('vivariums.empty.title') }}</EmptyTitle>
        <EmptyDescription>{{ t('vivariums.empty.description') }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button as-child>
          <Link route="vivariums.create"><Plus />{{ t('vivariums.empty.action') }}</Link>
        </Button>
      </EmptyContent>
    </Empty>
    <Empty v-else-if="empty" class="border border-dashed" data-empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><CalendarDays /></EmptyMedia>
        <EmptyTitle>{{ t('routine.agenda.empty_title') }}</EmptyTitle>
        <EmptyDescription>{{ t('routine.agenda.global_empty_description') }}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" size="sm" as-child>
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
        :categories="props.logCategories"
        :dose-units="props.doseUnits"
        :recurrence-options="props.recurrenceOptions"
        :today="props.today"
        :editing="editing"
        choose-vivarium
        :product-suggestions="props.productSuggestions"
        :task-suggestions="props.taskSuggestions"
        :suggestions-vivarium-id="props.suggestionsVivariumId"
        :return-to="returnTo"
      />
      <CompleteDialog
        :completing="completing"
        :categories="completingVivarium ? categoriesOf(completingVivarium) : []"
        :dose-units="props.doseUnits"
        :product-suggestions="
          completing ? productSuggestionsFor(completing.vivarium.id) : undefined
        "
        :task-suggestions="props.taskSuggestions"
        :suggestions-query="completing ? { vivarium: completing.vivarium.id } : undefined"
        :return-to="returnTo"
        @close="completing = null"
      />
      <AddDialog
        v-if="readingVivarium"
        v-model:open="readingOpen"
        :vivarium="readingVivarium"
        :reading-fields="readingFieldsOf(readingVivarium)"
        :categories="categoriesOf(readingVivarium)"
        :dose-units="props.doseUnits"
        :qs="returnTo"
        :product-suggestions="productSuggestionsFor(readingVivarium.id)"
        :task-suggestions="props.taskSuggestions"
        :suggestions-query="{ vivarium: readingVivarium.id }"
        without-trigger
      />
    </template>
  </div>
</template>
