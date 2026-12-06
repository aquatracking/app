<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import EntryChoice from '~/components/log_entries/entry_choice.vue'
import LogEntryForm from '~/components/log_entries/log_entry_form.vue'

/**
 * The form of an entry of the log being edited, over the log
 * (docs/features/13-log.md), filled from the entry of the list: there is
 * no route to read one. Its category may change, among those of the log:
 * an entry does not become a reading.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'volumeLiters'>
  /**
   * The entry being edited, null when the window is closed.
   */
  entry: Data.LogEntry | null
  categories: Data.LogCategory[]
  doseUnits: string[]
  /**
   * Filter and page of the log to go back to.
   */
  qs: Record<string, string | number>
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
}>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()

const choice = ref<string | null>(null)
const occurredAt = ref<string>()

/**
 * Filled when an entry is opened, not at each visit: a refused form
 * sends the same entry again and must keep what was entered.
 */
watch(
  () => props.entry?.id,
  () => {
    choice.value = props.entry?.category ?? null
    occurredAt.value = props.entry?.localOccurredAt
  },
  { immediate: true }
)

const category = computed(() => props.categories.find(({ code }) => code === choice.value))
</script>

<template>
  <ResponsiveDialog
    :open="props.entry !== null"
    :title="t('log.entry.edit_title')"
    @update:open="(open) => open || emit('close')"
  >
    <div v-if="props.entry" class="flex min-h-0 flex-1 flex-col gap-4">
      <EntryChoice v-model="choice" :categories="props.categories" :label="t('log.filter.label')" />
      <LogEntryForm
        v-if="category"
        :key="`${props.entry.id}-${category.code}`"
        v-model:occurred-at="occurredAt"
        :vivarium="props.vivarium"
        :category="category"
        :dose-units="props.doseUnits"
        :entry="props.entry"
        :qs="props.qs"
        :product-suggestions="props.productSuggestions"
        :task-suggestions="props.taskSuggestions"
        @success="emit('close')"
        @cancel="emit('close')"
      />
    </div>
  </ResponsiveDialog>
</template>
