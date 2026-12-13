<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import { type LogEntryDraft, useLog } from '~/composables/use_log'
import { type RoutineReturn, returnQs } from '~/composables/use_routine'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import LogEntryForm from '~/components/log_entries/log_entry_form.vue'

/**
 * A template of the routine to complete: a recurring task or a planned
 * entry, with the vivarium it is on.
 */
export interface Completing {
  kind: 'recurring' | 'planned'
  template: Pick<
    Data.PlannedEntry,
    | 'id'
    | 'category'
    | 'volumeLiters'
    | 'productName'
    | 'dose'
    | 'doseUnit'
    | 'task'
    | 'inhabitantId'
    | 'movement'
    | 'quantity'
    | 'comment'
    | 'instructions'
  >
  vivarium: Pick<Data.Vivarium, 'id' | 'volumeLiters'>
}

/**
 * "Done" on a recurring task or a planned entry
 * (docs/features/15-routine.md, "Réaliser"): the window of a log entry,
 * titled "New entry", without choice of category, its fields and its
 * comment filled from the template, dated now. Everything can be
 * changed but the category, with the rules of the log. Its "Completes"
 * field is set on the task or the planned entry, and does not change. A
 * dose or a unit from the template counts as entered: the suggestions of
 * products do not replace them. The inhabitant of a template that has
 * one is chosen and not modifiable (docs/features/17-population.md). The instructions of the template are
 * shown above, read-only: they are not copied to the entry.
 */
const props = defineProps<{
  completing: Completing | null
  categories: Data.LogCategory[]
  doseUnits: string[]
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  suggestionsQuery?: Record<string, string>
  returnTo: RoutineReturn
}>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const { localNow } = useMeasures()
const { inputQuantity } = useLog()

const occurredAt = ref<string>()
const draft = ref<LogEntryDraft>()

/**
 * Filled when the window opens, not at each visit: a refused form sends
 * the same page again and must keep what was entered.
 */
watch(
  () => props.completing?.template.id,
  () => {
    const template = props.completing?.template
    occurredAt.value = localNow()
    draft.value = template
      ? reactive({
          volume: inputQuantity(template.volumeLiters),
          productName: template.productName ?? '',
          dose: inputQuantity(template.dose),
          doseUnit: template.doseUnit ?? '',
          task: template.task ?? '',
          inhabitantId: template.inhabitantId ?? '',
          movement: template.movement ?? '',
          quantity: template.quantity === null ? '' : String(template.quantity),
          comment: template.comment ?? '',
          prefilled: { dose: '', doseUnit: '' },
        })
      : undefined
  },
  { immediate: true }
)

const category = computed(() =>
  props.categories.find(({ code }) => code === props.completing?.template.category)
)
</script>

<template>
  <ResponsiveDialog
    :open="props.completing !== null"
    :title="t('log.new')"
    @update:open="(open) => open || emit('close')"
  >
    <div v-if="props.completing && category" class="flex min-h-0 flex-1 flex-col gap-4">
      <LogEntryForm
        :key="props.completing.template.id"
        v-model:occurred-at="occurredAt"
        :vivarium="props.completing.vivarium"
        :category="category"
        :dose-units="props.doseUnits"
        :draft="draft"
        :completes="{ kind: props.completing.kind, id: props.completing.template.id }"
        :inhabitant-fixed="props.completing.template.inhabitantId !== null"
        :qs="returnQs(props.returnTo)"
        :product-suggestions="props.productSuggestions"
        :task-suggestions="props.taskSuggestions"
        :suggestions-query="props.suggestionsQuery"
        @success="emit('close')"
        @cancel="emit('close')"
      >
        <template v-if="props.completing.template.instructions" #before>
          <section
            class="shrink-0 rounded-md bg-muted px-3 py-2 text-sm"
            aria-labelledby="complete-instructions"
            data-instructions
          >
            <h3 id="complete-instructions" class="font-medium">
              {{ t('routine.form.instructions') }}
            </h3>
            <p class="break-words whitespace-pre-line text-muted-foreground">
              {{ props.completing.template.instructions }}
            </p>
          </section>
        </template>
      </LogEntryForm>
    </div>
  </ResponsiveDialog>
</template>
