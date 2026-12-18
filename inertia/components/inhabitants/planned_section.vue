<script setup lang="ts">
import { computed, ref } from 'vue'
import { CalendarClock } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import type { RoutineReturn } from '~/composables/use_routine'
import RoutineRow from '~/components/routine/routine_row.vue'
import PlanDialog, { type PlanEditing } from '~/components/routine/plan_dialog.vue'
import CompleteDialog, { type Completing } from '~/components/routine/complete_dialog.vue'

/**
 * The "Planned" section of the population and of the page of an
 * inhabitant (docs/features/17-population.md, "Prévu d'un habitant"):
 * the lines of the "To do" page, their instructions cut to two lines,
 * with "Done" and the "⋯" menu, which open the windows of that page and
 * come back to this one. Hidden without line; read-only on an archived
 * vivarium.
 */
const props = defineProps<{
  items: Data.AgendaItem[]
  vivarium: Pick<Data.Vivarium, 'id' | 'name' | 'volumeLiters' | 'isArchived'>
  categories: Data.LogCategory[]
  doseUnits: string[]
  recurrenceOptions: {
    frequencies: string[]
    maxIntervals: Record<string, number>
    monthWeeks: number[]
    weekdays: number[]
  }
  today: string
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  returnTo: RoutineReturn
}>()

const { t } = useI18n()

const archived = computed(() => props.vivarium.isArchived)

const planVivariums = computed(() => [
  {
    id: props.vivarium.id,
    name: props.vivarium.name,
    categoryCodes: props.categories.map(({ code }) => code),
  },
])

const planning = ref(false)
const editing = ref<PlanEditing | null>(null)
function edit(item: Data.AgendaItem) {
  if (item.task) editing.value = { kind: 'recurring', template: item.task }
  else if (item.entry) editing.value = { kind: 'planned', template: item.entry }
  planning.value = true
}

const completing = ref<Completing | null>(null)
function complete(item: Data.AgendaItem) {
  const template = item.task ?? item.entry
  if (template) {
    completing.value = {
      kind: item.task ? 'recurring' : 'planned',
      template,
      vivarium: props.vivarium,
    }
  }
}
</script>

<template>
  <section
    v-if="props.items.length > 0"
    class="flex flex-col gap-2"
    aria-labelledby="planned-title"
    data-section="planned"
  >
    <h2
      id="planned-title"
      class="flex items-center gap-2 text-sm font-medium text-muted-foreground"
    >
      <CalendarClock class="size-4" aria-hidden="true" />
      {{ t('population.planned') }}
    </h2>
    <ul class="divide-y rounded-lg border">
      <template v-for="item in props.items" :key="(item.task ?? item.entry)?.id">
        <RoutineRow
          v-if="item.kind === 'recurring' || item.kind === 'planned'"
          :kind="item.kind"
          :task="item.task"
          :entry="item.entry"
          :read-only="archived"
          :link-inhabitant="props.returnTo.from === 'population'"
          :return-to="props.returnTo"
          @done="complete(item)"
          @edit="edit(item)"
        />
      </template>
    </ul>
  </section>

  <template v-if="!archived">
    <PlanDialog
      v-model:open="planning"
      :vivariums="planVivariums"
      :categories="props.categories"
      :dose-units="props.doseUnits"
      :recurrence-options="props.recurrenceOptions"
      :today="props.today"
      :editing="editing"
      :product-suggestions="props.productSuggestions"
      :task-suggestions="props.taskSuggestions"
      :return-to="props.returnTo"
    />
    <CompleteDialog
      :completing="completing"
      :categories="props.categories"
      :dose-units="props.doseUnits"
      :product-suggestions="props.productSuggestions"
      :task-suggestions="props.taskSuggestions"
      :return-to="props.returnTo"
      @close="completing = null"
    />
  </template>
</template>
