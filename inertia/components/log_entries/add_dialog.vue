<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Plus } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { READING_CHOICE } from '~/composables/use_log'
import { useMeasures } from '~/composables/use_measures'
import ReadingForm from '~/components/measures/reading_form.vue'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import EntryChoice from '~/components/log_entries/entry_choice.vue'
import LogEntryForm from '~/components/log_entries/log_entry_form.vue'

/**
 * The primary action of the dashboard, the charts and the activity
 * (docs/ui.md, docs/features/13-log.md): a button, floating at the bottom
 * of the screen on mobile, that opens a window, or a panel from the
 * bottom on mobile, to create a reading or an entry of the log.
 *
 * With "readingFields", "Add": the choice starts with "Reading", on
 * which the window opens, so that entering a reading takes no more step
 * than before, unless the page gives another choice. Without tracked measures, it invites
 * to add some instead (docs/features/06-measures.md), or to ask the
 * owner, who alone changes them. Without "readingFields" (page of an
 * inhabitant), "New entry": the categories only.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium.Variants['forViewer'], 'id' | 'isOwner' | 'volumeLiters'>
  categories: Data.LogCategory[]
  doseUnits: string[]
  readingFields?: Data.MeasureTypeDefinition[]
  /**
   * Choice the window opens on: "reading", a category, or null for none.
   * By default the reading, or none without "readingFields".
   */
  initialChoice?: string | null
  /**
   * What the server needs to go back to the page: "activity" from the
   * activity page (docs/features/20-activity.md), or the page of the
   * routine (docs/features/15-routine.md).
   */
  qs?: Record<string, string | number>
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  suggestionsQuery?: Record<string, string>
  /**
   * Opened by the page ("Reading" of a line of the "To do" page), without
   * a button of its own.
   */
  withoutTrigger?: boolean
  /**
   * "New entry" of the page of an inhabitant
   * (docs/features/17-population.md): the category "inhabitants" with
   * this inhabitant, without choice.
   */
  inhabitant?: string
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { localNow } = useMeasures()

const withReading = computed(() => props.readingFields !== undefined)
const label = computed(() => (withReading.value ? t('log.add') : t('log.new')))

const choice = ref<string | null>(null)
const occurredAt = ref<string>()

/**
 * Each opening starts over: the first choice, and now. Changing the
 * choice then keeps the date and time; the other fields and the errors
 * start over with the form of the new choice.
 */
watch(
  open,
  (isOpen) => {
    if (isOpen) {
      choice.value =
        props.initialChoice === undefined
          ? withReading.value
            ? READING_CHOICE
            : null
          : props.initialChoice
      occurredAt.value = localNow()
    }
  },
  { immediate: true }
)

const category = computed(() => props.categories.find(({ code }) => code === choice.value))
</script>

<template>
  <ResponsiveDialog v-model:open="open" :title="label">
    <template v-if="!props.withoutTrigger" #trigger>
      <Button
        class="fixed right-4 bottom-4 z-40 h-12 rounded-full px-5 shadow-lg md:static md:h-8 md:rounded-lg md:px-2.5 md:shadow-none"
      >
        <Plus />{{ label }}
      </Button>
    </template>
    <div v-if="open" class="flex min-h-0 flex-1 flex-col gap-4">
      <EntryChoice
        v-if="!props.inhabitant"
        v-model="choice"
        :categories="props.categories"
        :with-reading="withReading"
      />

      <template v-if="choice === READING_CHOICE && props.readingFields">
        <ReadingForm
          v-if="props.readingFields.length > 0"
          v-model:measured-at="occurredAt"
          :vivarium="props.vivarium"
          :fields="props.readingFields"
          :qs="props.qs"
          @success="open = false"
          @cancel="open = false"
        />
        <template v-else>
          <p class="px-1 text-sm text-muted-foreground">
            {{
              props.vivarium.isOwner
                ? t('measures.reading.no_tracked_measures')
                : t('measures.reading.no_tracked_measures_member')
            }}
          </p>
          <Button v-if="props.vivarium.isOwner" as-child>
            <Link route="tracked_measures.index" :params="{ id: props.vivarium.id }">{{
              t('measures.reading.add_tracked_measures')
            }}</Link>
          </Button>
        </template>
      </template>
      <LogEntryForm
        v-else-if="category"
        :key="category.code"
        v-model:occurred-at="occurredAt"
        :vivarium="props.vivarium"
        :category="category"
        :dose-units="props.doseUnits"
        :qs="props.qs"
        :product-suggestions="props.productSuggestions"
        :task-suggestions="props.taskSuggestions"
        :suggestions-query="props.suggestionsQuery"
        :inhabitant="props.inhabitant"
        @success="open = false"
        @cancel="open = false"
      />
      <p v-else class="px-1 text-sm text-muted-foreground">{{ t('log.form.choose_category') }}</p>
    </div>
  </ResponsiveDialog>
</template>
