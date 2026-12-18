<script setup lang="ts">
import { computed, ref } from 'vue'
import { Pencil, Repeat, Trash2 } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useLog } from '~/composables/use_log'
import { useDates } from '~/composables/use_dates'
import { usePopulation } from '~/composables/use_population'
import PageHeader from '~/components/page_header.vue'
import { DropdownMenuItem, DropdownMenuSeparator } from '~/components/ui/dropdown-menu'
import AddDialog from '~/components/log_entries/add_dialog.vue'
import LogEntryActions from '~/components/log_entries/log_entry_actions.vue'
import EditLogEntryDialog from '~/components/log_entries/edit_log_entry_dialog.vue'
import InhabitantDialog from '~/components/inhabitants/inhabitant_dialog.vue'
import DeleteInhabitantDialog from '~/components/inhabitants/delete_inhabitant_dialog.vue'
import PlannedSection from '~/components/inhabitants/planned_section.vue'

defineOptions({ layout: AppLayout })

/**
 * Page of an inhabitant (docs/features/17-population.md): its card, its
 * current number, what is planned for it ("Planned"), and its entries
 * from the most recent, 50 per page, each with the number after it. "New entry" opens the window of a log
 * entry on this inhabitant; its entries are edited and deleted with the
 * windows of the log, which come back here. A planned inhabitant
 * (docs/features/18-planned-inhabitants.md) shows "Not arrived yet"
 * instead of its number, without "New entry" nor "Delete": its card goes
 * with the drop of its arrival. Read-only on an archived vivarium.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  inhabitant: Data.Inhabitant
  entries: Data.LogEntry[]
  pagination: { currentPage: number; lastPage: number }
  canDelete: boolean
  planned: Data.AgendaItem[]
  today: string
  recurrenceOptions: {
    frequencies: string[]
    maxIntervals: Record<string, number>
    monthWeeks: number[]
    weekdays: number[]
  }
  logCategories: Data.LogCategory[]
  doseUnits: string[]
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  recurringTaskOptions: Data.RecurringTask.Variants['forOption'][]
  plannedEntryOptions: Data.PlannedEntry.Variants['forOption'][]
  inhabitantOptions: Data.Inhabitant.Variants['forOption'][]
}>()

const { t } = useI18n()
const { timeLabel } = useLog()
const { formatDate } = useDates()
const { countLabel, movementDetails, formatCount, longDate } = usePopulation()

/**
 * Where the forms of the entries go back to: this page, on the same page
 * of the list ("from=inhabitant").
 */
const pageQs = computed((): Record<string, number> =>
  props.pagination.currentPage > 1 ? { page: props.pagination.currentPage } : {}
)
const qs = computed((): Record<string, string | number> => ({
  from: 'inhabitant',
  inhabitant: props.inhabitant.id,
  ...pageQs.value,
}))

const adding = ref(false)
const editingCard = ref(false)
const deleting = ref(false)

const editedId = ref<string | null>(null)
const edited = computed(() => props.entries.find(({ id }) => id === editedId.value) ?? null)

const planned = computed(() => props.inhabitant.plannedMovement !== null)

const status = computed(() => {
  if (props.inhabitant.plannedMovement) {
    return props.inhabitant.plannedMovement === 'birth'
      ? t('population.not_born')
      : t('population.not_arrived')
  }
  if (props.inhabitant.former) {
    return props.inhabitant.departedAt
      ? t('population.former_since', { date: longDate(props.inhabitant.departedAt) })
      : t('population.former_without_entries')
  }
  return props.inhabitant.firstAt
    ? t('population.individuals', {
        count: props.inhabitant.count,
        date: longDate(props.inhabitant.firstAt),
      })
    : null
})
</script>

<template>
  <Head :title="props.inhabitant.displayName" />
  <!-- On mobile, room for the floating "New entry" button at the end of the page -->
  <div class="flex flex-col gap-6" :class="{ 'pb-16 md:pb-0': !props.vivarium.isArchived }">
    <PageHeader :title="props.inhabitant.displayName">
      <p class="text-muted-foreground" data-card>
        <template v-if="props.inhabitant.name">{{ props.inhabitant.species }} · </template>
        <template v-if="props.inhabitant.scientificName"
          ><i>{{ props.inhabitant.scientificName }}</i> ·
        </template>
        {{ t(`population.kinds.${props.inhabitant.kind}`) }}
        <template v-if="!props.inhabitant.counted"> · {{ t('population.not_counted') }}</template>
      </p>
      <template v-if="!props.vivarium.isArchived && !planned" #actions>
        <AddDialog
          v-model:open="adding"
          :vivarium="props.vivarium"
          :categories="props.logCategories"
          :dose-units="props.doseUnits"
          initial-category="inhabitants"
          :inhabitant="props.inhabitant.id"
          :qs="qs"
        />
      </template>
      <template v-if="!props.vivarium.isArchived" #menu>
        <DropdownMenuItem @select="editingCard = true"
          ><Pencil />{{ t('population.actions.edit') }}</DropdownMenuItem
        >
        <template v-if="props.canDelete && !planned">
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" data-delete @select="deleting = true">
            <Trash2 />{{ t('population.actions.delete') }}
          </DropdownMenuItem>
        </template>
      </template>
    </PageHeader>

    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span v-if="!planned" class="text-5xl font-semibold tracking-tight tabular-nums" data-count>{{
        countLabel(props.inhabitant)
      }}</span>
      <span v-if="status" class="text-muted-foreground" data-status>{{ status }}</span>
    </div>

    <PlannedSection
      :items="props.planned"
      :vivarium="props.vivarium"
      :categories="props.logCategories"
      :dose-units="props.doseUnits"
      :recurrence-options="props.recurrenceOptions"
      :today="props.today"
      :product-suggestions="props.productSuggestions"
      :task-suggestions="props.taskSuggestions"
      :return-to="{ from: 'inhabitant', inhabitant: props.inhabitant.id }"
    />

    <section v-if="props.entries.length > 0" class="flex flex-col gap-2">
      <h2 class="text-sm font-medium text-muted-foreground">
        {{ t('population.entries.title') }}
      </h2>
      <ol class="divide-y rounded-lg border">
        <li
          v-for="entry in props.entries"
          :key="entry.id"
          class="flex items-start gap-3 px-4 py-3"
          :data-entry="entry.id"
        >
          <time
            :datetime="entry.occurredAt"
            class="flex w-28 shrink-0 flex-col text-sm text-muted-foreground"
          >
            <span>{{ formatDate(entry.occurredAt) }}</span>
            <span>{{ timeLabel(entry.occurredAt) }}</span>
          </time>
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <p class="flex flex-wrap items-baseline gap-x-2">
              <span class="font-medium" data-details>{{ movementDetails(entry) }}</span>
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
          <span
            v-if="entry.countAfter !== null"
            class="shrink-0 text-lg font-semibold tabular-nums"
            :title="t('population.entries.count_after')"
            data-count-after
            >{{ formatCount(entry.countAfter) }}</span
          >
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
            route="inhabitants.show"
            :params="{ id: props.vivarium.id, inhabitantId: props.inhabitant.id }"
            :qs="{ page: props.pagination.currentPage - 1 }"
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
            route="inhabitants.show"
            :params="{ id: props.vivarium.id, inhabitantId: props.inhabitant.id }"
            :qs="{ page: props.pagination.currentPage + 1 }"
            >{{ t('log.pagination.next') }}</Link
          >
        </Button>
      </span>
    </nav>

    <template v-if="!props.vivarium.isArchived">
      <EditLogEntryDialog
        :vivarium="props.vivarium"
        :entry="edited"
        :categories="props.logCategories"
        :dose-units="props.doseUnits"
        :qs="qs"
        @close="editedId = null"
      />
      <InhabitantDialog
        v-model:open="editingCard"
        :vivarium-id="props.vivarium.id"
        :inhabitant="props.inhabitant"
        :qs="pageQs"
      />
      <DeleteInhabitantDialog
        v-if="props.canDelete"
        v-model:open="deleting"
        :vivarium-id="props.vivarium.id"
        :inhabitant="props.inhabitant"
      />
    </template>
  </div>
</template>
