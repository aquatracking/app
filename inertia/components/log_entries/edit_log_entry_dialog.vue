<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useChosenPhotos } from '~/composables/use_log_photos'
import { type LogEntryDraft, useLog } from '~/composables/use_log'
import { provideWindowData } from '~/composables/use_window_data'
import WindowLoading from '~/components/window_loading.vue'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import CategoryField from '~/components/log_entries/category_field.vue'
import LogEntryForm from '~/components/log_entries/log_entry_form.vue'

/**
 * The form of an entry of the log being edited, over the log
 * (docs/features/13-log.md), filled from the entry of the list: there is
 * no route to read one. Its category may change, among those of the log:
 * an entry does not become a reading. An "inhabitants" entry keeps its
 * category, and no other entry becomes one
 * (docs/features/17-population.md).
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'volumeLiters'>
  /**
   * The entry being edited, null when the window is closed.
   */
  entry: Data.LogEntry | null
  /**
   * Filter and page of the log, or page of the inhabitant, to go back to.
   */
  qs: Record<string, string | number>
}>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const { entryDraft } = useLog()
const { data, ready, failure, load } = provideWindowData(() =>
  props.entry ? props.vivarium.id : null
)

const choice = ref('')
const occurredAt = ref<string>()
const draft = ref<LogEntryDraft>()
const photos = useChosenPhotos()

/**
 * Filled when an entry is opened, not at each visit: a refused form
 * sends the same entry again and must keep what was entered. What is
 * entered is also kept when the category changes.
 */
watch(
  () => props.entry?.id,
  () => {
    choice.value = props.entry?.category ?? ''
    occurredAt.value = props.entry?.localOccurredAt
    draft.value = props.entry ? entryDraft(props.entry) : undefined
    photos.reset()
  },
  { immediate: true }
)

const inhabitants = computed(() => props.entry?.category === 'inhabitants')
const choices = computed(() =>
  (data.logCategories ?? []).filter(({ code }) => code !== 'inhabitants')
)
const category = computed(() => data.logCategories?.find(({ code }) => code === choice.value))
</script>

<template>
  <ResponsiveDialog
    :open="props.entry !== null"
    :title="t('log.entry.edit_title')"
    @update:open="(open) => open || emit('close')"
  >
    <WindowLoading v-if="props.entry && !ready" :failure="failure" @retry="load" />
    <div v-else-if="props.entry" class="flex flex-col gap-4">
      <CategoryField v-if="!inhabitants" v-model="choice" :categories="choices" />
      <LogEntryForm
        v-if="category"
        :key="`${props.entry.id}-${category.code}`"
        v-model:occurred-at="occurredAt"
        :vivarium="props.vivarium"
        :category="category"
        :entry="props.entry"
        :draft="draft"
        :qs="props.qs"
        :photos="photos"
        @success="emit('close')"
        @cancel="emit('close')"
      />
    </div>
  </ResponsiveDialog>
</template>
