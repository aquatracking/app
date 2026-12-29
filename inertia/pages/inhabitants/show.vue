<script setup lang="ts">
import { computed, ref } from 'vue'
import { Pencil, Plus, Repeat, Trash2 } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Card } from '~/components/ui/card'
import { Button } from '~/components/ui/button'
import { useNow } from '~/composables/use_now'
import { urlFor } from '~/client'
import FloatingButton from '~/components/floating_button.vue'
import { returnQs } from '~/composables/use_window_return'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { usePopulation } from '~/composables/use_population'
import { useEntryPhotos } from '~/composables/use_entry_photos'
import EntryPhotos from '~/components/photos/entry_photos.vue'
import PhotoViewer from '~/components/photos/photo_viewer.vue'
import StepCurve from '~/components/charts/step_curve.vue'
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
 * Page of an inhabitant (docs/features/17-population.md,
 * docs/features/19-interface-redesign.md): its card, its current number
 * with the totals of its entries, what is planned for it ("Planned", in a
 * column on the right on a wide screen), its curve ("Over time"), and its
 * entries from the most recent, 50 per page, each with the number after
 * it. "New entry" opens the window of a log
 * entry on this inhabitant; its entries are edited and deleted with the
 * windows of the log, which come back here. A planned inhabitant
 * (docs/features/18-planned-inhabitants.md) shows "Not arrived yet"
 * instead of its number, without "New entry" nor "Delete": its card goes
 * with the drop of its arrival. Read-only on an archived vivarium.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  inhabitant: Data.Inhabitant
  summary: Data.InhabitantSummary | null
  evolution: Data.EvolutionPoint[]
  entries: Data.LogEntry[]
  pagination: { currentPage: number; lastPage: number; total: number }
  canDelete: boolean
  planned: Data.AgendaItem[]
  today: string
}>()

const { t } = useI18n()
const { formatShortDate, formatTime } = useDates()
const { countLabel, movementDetails, formatCount, formatDifference } = usePopulation()
const now = useNow()

/**
 * Where the forms of the entries go back to: this page, on the same page
 * of the list ("from=inhabitant").
 */
const pageQs = computed((): Record<string, number> =>
  props.pagination.currentPage > 1 ? { page: props.pagination.currentPage } : {}
)
const returnTo = computed(() => ({
  from: 'inhabitant' as const,
  inhabitant: props.inhabitant.id,
  page: props.pagination.currentPage,
}))
const qs = computed(() => returnQs(returnTo.value))
const { opened, photoReturnQs, open, show, close, setInGallery, remove, onEdited } = useEntryPhotos(
  {
    vivariumId: props.vivarium.id,
    entries: () => props.entries,
    returnTo: () => returnTo.value,
  }
)

const adding = ref(false)
const editingCard = ref(false)
const deleting = ref(false)

const editedId = ref<string | null>(null)
const edited = computed(() => props.entries.find(({ id }) => id === editedId.value) ?? null)

const planned = computed(() => props.inhabitant.plannedMovement !== null)

/**
 * "Planned" stands beside the entries: alone, it takes the whole width.
 */
const twoColumns = computed(() => props.planned.length > 0 && props.entries.length > 0)

const status = computed(() => {
  if (props.inhabitant.plannedMovement) {
    return props.inhabitant.plannedMovement === 'birth'
      ? t('population.not_born')
      : t('population.not_arrived')
  }
  if (props.inhabitant.former) {
    return props.inhabitant.departedAt
      ? t('population.former_since', { date: formatShortDate(props.inhabitant.departedAt) })
      : t('population.former_without_entries')
  }
  return props.inhabitant.firstAt
    ? t('population.individuals', {
        count: props.inhabitant.count,
        date: formatShortDate(props.inhabitant.firstAt),
      })
    : null
})

/**
 * The totals of its entries, without those that are 0 or meaningless.
 */
const totals = computed(() => {
  if (!props.summary) return []
  const { presentAtStart, arrived, born, died, removed, censusDifference, lastCensusAt } =
    props.summary
  const number = (value: number | null) => (value === null ? null : formatCount(value))
  return [
    { key: 'present_at_start', value: number(presentAtStart) },
    { key: 'arrived', value: number(arrived) },
    { key: 'born', value: number(born) },
    { key: 'died', value: number(died) },
    { key: 'removed', value: number(removed) },
    {
      key: 'census_difference',
      value: censusDifference === null ? null : formatDifference(censusDifference),
    },
    { key: 'last_census', value: lastCensusAt && formatShortDate(lastCensusAt) },
  ].filter(({ value }) => value !== null)
})
</script>

<template>
  <Head :title="props.inhabitant.displayName" />
  <div class="flex flex-col gap-6">
    <PageHeader
      :title="props.inhabitant.displayName"
      :parent="{
        label: t('population.title'),
        href: urlFor('inhabitants.index', { id: props.vivarium.id }),
      }"
    >
      <p class="text-muted-foreground wrap-anywhere" data-card>
        <template v-if="props.inhabitant.name">{{ props.inhabitant.species }} · </template>
        <template v-if="props.inhabitant.scientificName"
          ><i>{{ props.inhabitant.scientificName }}</i> ·
        </template>
        {{ t(`population.kinds.${props.inhabitant.kind}`) }}
        <template v-if="!props.inhabitant.counted"> · {{ t('population.not_counted') }}</template>
      </p>
      <template v-if="!props.vivarium.isArchived && !planned" #actions>
        <FloatingButton data-new-entry @click="adding = true">
          <Plus />{{ t('log.new') }}
        </FloatingButton>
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

    <Card
      class="flex-row flex-wrap items-center justify-between gap-x-10 gap-y-4 px-4 py-5 text-base lg:px-6"
    >
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span
          v-if="!planned && !props.inhabitant.former"
          class="text-6xl leading-none font-semibold tracking-tight"
          data-count
          >{{ countLabel(props.inhabitant) }}</span
        >
        <span
          v-if="status"
          :class="
            planned || props.inhabitant.former ? 'text-xl font-semibold' : 'text-muted-foreground'
          "
          data-status
          >{{ status }}</span
        >
      </div>
      <dl v-if="totals.length > 0" class="flex flex-wrap gap-x-9 gap-y-3" data-summary>
        <div v-for="total in totals" :key="total.key">
          <dt class="text-sm text-muted-foreground">{{ t(`population.summary.${total.key}`) }}</dt>
          <dd class="text-lg font-semibold tabular-nums">{{ total.value }}</dd>
        </div>
      </dl>
    </Card>

    <div
      class="grid items-start gap-x-9 gap-y-6"
      :class="{ 'xl:grid-cols-[minmax(0,1fr)_18rem]': twoColumns }"
    >
      <PlannedSection
        :class="{ 'xl:col-start-2 xl:row-start-1': twoColumns }"
        :items="props.planned"
        :vivarium="props.vivarium"
        :today="props.today"
        :return-to="{ from: 'inhabitant', inhabitant: props.inhabitant.id }"
      />

      <div
        v-if="props.entries.length > 0"
        class="flex min-w-0 flex-col gap-6 xl:col-start-1 xl:row-start-1"
      >
        <section
          v-if="props.evolution.length > 0"
          class="flex flex-col gap-2"
          aria-labelledby="evolution-title"
          data-section="evolution"
        >
          <h2 id="evolution-title" class="flex items-baseline gap-2.5 text-lg font-semibold">
            {{ t('population.evolution.title') }}
            <span
              v-if="!props.inhabitant.counted"
              class="text-sm font-normal text-muted-foreground"
              data-estimate
              >{{ t('population.evolution.estimate') }}</span
            >
          </h2>
          <Card class="p-4">
            <StepCurve
              :points="props.evolution"
              :end="props.inhabitant.departedAt ? Date.parse(props.inhabitant.departedAt) : now"
              :departed="props.inhabitant.departedAt !== null"
              :counted="props.inhabitant.counted"
            />
          </Card>
        </section>

        <section class="flex flex-col gap-2" aria-labelledby="entries-title">
          <h2 id="entries-title" class="flex items-baseline gap-2.5 text-lg font-semibold">
            {{ t('population.entries.title') }}
            <span class="text-sm font-normal text-muted-foreground tabular-nums">{{
              formatCount(props.pagination.total)
            }}</span>
          </h2>
          <Card class="gap-0 py-0 text-base">
            <ol class="divide-y px-4">
              <li
                v-for="entry in props.entries"
                :key="entry.id"
                class="flex items-center gap-3 py-3"
                :data-entry="entry.id"
              >
                <time
                  :datetime="entry.occurredAt"
                  class="flex w-16 shrink-0 flex-col self-start sm:w-28"
                >
                  <span>{{ formatShortDate(entry.occurredAt) }}</span>
                  <span class="text-sm text-muted-foreground">{{
                    formatTime(entry.occurredAt)
                  }}</span>
                </time>
                <div class="flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere">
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
                  <EntryPhotos :entry="entry" @open="open" />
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
          </Card>
        </section>

        <nav
          v-if="props.pagination.lastPage > 1"
          class="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm"
        >
          <span class="min-w-0">
            <Button v-if="props.pagination.currentPage > 1" variant="secondary" as-child>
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
          <span class="min-w-0 text-right">
            <Button
              v-if="props.pagination.currentPage < props.pagination.lastPage"
              variant="secondary"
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
      </div>
    </div>

    <template v-if="!props.vivarium.isArchived">
      <AddDialog
        v-if="!planned"
        v-model:open="adding"
        :vivarium="props.vivarium"
        initial-choice="entry"
        initial-category="inhabitants"
        :inhabitant="props.inhabitant.id"
        :return-to="returnTo"
      />
      <EditLogEntryDialog
        :vivarium="props.vivarium"
        :entry="edited"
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

  <PhotoViewer
    v-if="opened"
    :vivarium="props.vivarium"
    :photo="opened.photo"
    :neighbours="opened.neighbours"
    :entry-qs="photoReturnQs"
    @close="close"
    @show="show"
    @gallery="setInGallery"
    @delete="remove"
    @edited="onEdited"
  />
</template>
