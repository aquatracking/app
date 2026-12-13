<script setup lang="ts">
import { computed, ref } from 'vue'
import { NotebookPen, Repeat } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { Link, useRouter } from '@adonisjs/inertia/vue'
import { LOG_ICONS, useLog } from '~/composables/use_log'
import { usePopulation } from '~/composables/use_population'
import PageHeader from '~/components/page_header.vue'
import AddDialog from '~/components/log_entries/add_dialog.vue'
import LogEntryActions from '~/components/log_entries/log_entry_actions.vue'
import EditLogEntryDialog from '~/components/log_entries/edit_log_entry_dialog.vue'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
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
 * Log of a vivarium (docs/features/13-log.md): its entries from the most
 * recent, grouped by local day of the viewer, 20 days per page, filtered
 * by category or not. "New entry" and "Edit" open the form of an entry
 * over the log. Read-only on an archived vivarium.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  entries: Data.LogEntry[]
  pagination: { currentPage: number; lastPage: number }
  category: string | null
  filtered: boolean
  logCategories: Data.LogCategory[]
  doseUnits: string[]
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
const router = useRouter()
const { categoryLabel, entryDetails, dayLabel, timeLabel } = useLog()
const { movementLabel, quantityDetails } = usePopulation()

/**
 * The entries by local day, in the order the server sends them: the day
 * is the date of their local time.
 */
const days = computed(() => {
  const groups: { date: string; entries: Data.LogEntry[] }[] = []
  for (const entry of props.entries) {
    const date = entry.localOccurredAt.slice(0, 10)
    const last = groups.at(-1)
    if (last?.date === date) {
      last.entries.push(entry)
    } else {
      groups.push({ date, entries: [entry] })
    }
  }
  return groups
})

/**
 * Filter and page kept by the edit and delete forms and the pagination.
 */
const qs = computed(() => ({
  ...(props.category ? { category: props.category } : {}),
  ...(props.pagination.currentPage > 1 ? { page: props.pagination.currentPage } : {}),
}))

const adding = ref(false)

/**
 * The entry being edited: found again in the list after each visit, so
 * that the window closes when it is gone.
 */
const editedId = ref<string | null>(null)
const edited = computed(() => props.entries.find(({ id }) => id === editedId.value) ?? null)

function filter(category: string) {
  router.get(
    { route: 'log_entries.index', routeParams: { id: props.vivarium.id } },
    category ? { category } : {}
  )
}
</script>

<template>
  <Head :title="t('log.title')" />
  <!-- On mobile, room for the floating "New entry" button at the end of the page -->
  <div class="flex flex-col gap-6" :class="{ 'pb-16 md:pb-0': !props.vivarium.isArchived }">
    <PageHeader :title="t('log.title')" :description="t('log.description')">
      <template v-if="!props.vivarium.isArchived" #actions>
        <AddDialog
          v-model:open="adding"
          :vivarium="props.vivarium"
          :categories="props.logCategories"
          :dose-units="props.doseUnits"
          :initial-category="props.category"
          :qs="props.category ? { category: props.category } : {}"
          :product-suggestions="props.productSuggestions"
          :task-suggestions="props.taskSuggestions"
        />
      </template>
    </PageHeader>

    <label
      v-if="props.entries.length > 0 || props.filtered"
      class="flex items-center gap-2 self-start text-sm"
    >
      <span class="text-muted-foreground">{{ t('log.filter.label') }}</span>
      <NativeSelect
        id="log-category"
        :model-value="props.category ?? ''"
        @change="filter(($event.target as HTMLSelectElement).value)"
      >
        <NativeSelectOption value="">{{ t('log.filter.all') }}</NativeSelectOption>
        <NativeSelectOption
          v-for="option in props.logCategories"
          :key="option.code"
          :value="option.code"
        >
          {{ categoryLabel(option.code) }}
        </NativeSelectOption>
      </NativeSelect>
    </label>

    <Empty v-if="props.entries.length === 0" class="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon"><NotebookPen /></EmptyMedia>
        <template v-if="props.filtered">
          <EmptyDescription>{{ t('log.empty_filtered') }}</EmptyDescription>
        </template>
        <template v-else>
          <EmptyTitle>{{ t('log.empty.title') }}</EmptyTitle>
          <EmptyDescription>{{ t('log.empty.description') }}</EmptyDescription>
        </template>
      </EmptyHeader>
      <EmptyContent v-if="!props.filtered && !props.vivarium.isArchived">
        <Button variant="outline" size="sm" data-empty-action @click="adding = true">{{
          t('log.new')
        }}</Button>
      </EmptyContent>
    </Empty>

    <section v-for="day in days" :key="day.date" class="flex flex-col gap-2" :data-day="day.date">
      <h2 class="text-sm font-medium text-muted-foreground">
        {{ dayLabel(day.entries[0].occurredAt) }}
      </h2>
      <ol class="divide-y rounded-lg border">
        <li
          v-for="entry in day.entries"
          :key="entry.id"
          class="flex items-start gap-3 px-4 py-3"
          :data-entry="entry.id"
        >
          <component
            :is="LOG_ICONS[entry.category]"
            class="mt-0.5 size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <p class="flex flex-wrap items-baseline gap-x-2">
              <span v-if="entry.inhabitant" class="min-w-0 break-words" data-details
                ><span class="font-medium">{{ movementLabel(entry.movement!) }}</span> ·
                <Link
                  route="inhabitants.show"
                  :params="{ id: props.vivarium.id, inhabitantId: entry.inhabitant.id }"
                  class="underline underline-offset-4"
                  >{{ entry.inhabitant.displayName }}</Link><template v-if="quantityDetails(entry)">
                  · {{ quantityDetails(entry) }}</template
                >
              </span>
              <span v-else class="font-medium">{{ categoryLabel(entry.category) }}</span>
              <template v-if="!entry.inhabitant && entryDetails(entry)">
                <span class="text-muted-foreground" aria-hidden="true">–</span>
                <span class="min-w-0 break-words" data-details>{{ entryDetails(entry) }}</span>
              </template>
              <time :datetime="entry.occurredAt" class="text-sm text-muted-foreground">{{
                timeLabel(entry.occurredAt)
              }}</time>
              <span v-if="entry.recurringTaskId" class="self-center" data-linked>
                <Repeat class="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span class="sr-only">{{ t('routine.completes.linked') }}</span>
              </span>
            </p>
            <p v-if="entry.comment" class="text-sm break-words whitespace-pre-line">
              {{ entry.comment }}
            </p>
            <p v-if="entry.author" class="text-sm text-muted-foreground" data-author>
              {{ t('log.author', { name: entry.author.name ?? t('log.deleted_account') }) }}
            </p>
          </div>
          <LogEntryActions
            v-if="!props.vivarium.isArchived"
            :vivarium="props.vivarium"
            :entry="entry"
            :qs="qs"
            @edit="editedId = entry.id"
          />
        </li>
      </ol>
    </section>

    <nav v-if="props.pagination.lastPage > 1" class="grid grid-cols-3 items-center gap-2 text-sm">
      <span>
        <Button v-if="props.pagination.currentPage > 1" variant="outline" size="sm" as-child>
          <Link
            route="log_entries.index"
            :params="{ id: props.vivarium.id }"
            :qs="{ ...qs, page: props.pagination.currentPage - 1 }"
            >{{ t('log.pagination.previous') }}</Link
          >
        </Button>
      </span>
      <span class="text-center text-muted-foreground">{{
        t('log.pagination.page', {
          page: props.pagination.currentPage,
          last: props.pagination.lastPage,
        })
      }}</span>
      <span class="text-right">
        <Button
          v-if="props.pagination.currentPage < props.pagination.lastPage"
          variant="outline"
          size="sm"
          as-child
        >
          <Link
            route="log_entries.index"
            :params="{ id: props.vivarium.id }"
            :qs="{ ...qs, page: props.pagination.currentPage + 1 }"
            >{{ t('log.pagination.next') }}</Link
          >
        </Button>
      </span>
    </nav>

    <EditLogEntryDialog
      v-if="!props.vivarium.isArchived"
      :vivarium="props.vivarium"
      :entry="edited"
      :categories="props.logCategories"
      :dose-units="props.doseUnits"
      :qs="qs"
      :product-suggestions="props.productSuggestions"
      :task-suggestions="props.taskSuggestions"
      @close="editedId = null"
    />
  </div>
</template>
