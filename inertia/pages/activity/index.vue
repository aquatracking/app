<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { Head } from '@inertiajs/vue3'
import { ChartLine, Inbox } from '@lucide/vue'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { Link, useRouter } from '@adonisjs/inertia/vue'
import PageHeader from '~/components/page_header.vue'
import { useMeasures } from '~/composables/use_measures'
import EntryRow from '~/components/activity/entry_row.vue'
import { READING_CHOICE, useLog } from '~/composables/use_log'
import ReadingRow from '~/components/activity/reading_row.vue'
import { DropdownMenuItem } from '~/components/ui/dropdown-menu'
import AddDialog from '~/components/log_entries/add_dialog.vue'
import ReadingForm from '~/components/measures/reading_form.vue'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import DeviceDayRow from '~/components/activity/device_day_row.vue'
import { Tabs, TabsList, TabsTrigger } from '~/components/ui/tabs'
import { useActivity, type EntryItem } from '~/composables/use_activity'
import EditLogEntryDialog from '~/components/log_entries/edit_log_entry_dialog.vue'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '~/components/ui/empty'
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from '~/components/ui/native-select'

defineOptions({ layout: AppLayout })

type Tab = 'all' | 'readings' | 'log' | 'devices'

/**
 * Activity of a vivarium (docs/features/20-activity.md): its readings,
 * its log and the measures of its sensors, by local day, 20 days per
 * page. The query strings of the tabs and of the pages come from the
 * server; "activity" goes back to it with each change.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  tab: Tab
  tabs: { tab: Tab; qs: Record<string, string> }[]
  filters: { type: string | null; category: string | null; device: string | null }
  date: string | null
  today: string
  types: Data.MeasureType[] | null
  devices: { id: string; name: string }[] | null
  days: Data.ActivityDay[]
  older: Record<string, string> | null
  newer: Record<string, string> | null
  activity: string
  deviceDay?: Data.DeviceDay | null
  deviceHour?: Data.DeviceMeasure[] | null
  periodCount?: { deviceId: string; count: number } | null
  editedReading: Data.Reading.Variants['forEdit'] | null
  editedFields: Data.MeasureTypeDefinition[]
  readingFields: Data.MeasureTypeDefinition[]
  logCategories: Data.LogCategory[]
  doseUnits: string[]
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  recurringTaskOptions: Data.RecurringTask.Variants['forOption'][]
  plannedEntryOptions: Data.PlannedEntry.Variants['forOption'][]
  inhabitantOptions: Data.Inhabitant.Variants['forOption'][]
}>()

const { t } = useI18n()
const router = useRouter()
const { typeLabel } = useMeasures()
const { categoryLabel } = useLog()
const { dayHeading } = useActivity()

/**
 * What goes with each change, for the server to come back here: never a
 * filter under its own name, which would win over a field of the form.
 */
const writeQs = computed(() => ({ activity: props.activity }))

const filtered = computed(() => Object.values(props.filters).some((filter) => filter !== null))

/**
 * Only a parameter the tab offers has a chart to open.
 */
const chartType = computed(() => props.types?.find(({ code }) => code === props.filters.type))

/**
 * The page with the current tab, from the start of the list, or from a
 * day.
 */
function visit(filters: Record<string, string>) {
  router.get(
    { route: 'activity.index', routeParams: { id: props.vivarium.id } },
    { ...(props.tab === 'all' ? {} : { tab: props.tab }), ...filters },
    { preserveState: true }
  )
}

function given(filters: Record<string, string | null>) {
  return Object.fromEntries(
    Object.entries(filters).filter((filter): filter is [string, string] => !!filter[1])
  )
}

/**
 * The single list of the readings and of the log: its values are
 * "type:<code>" and "category:<code>".
 */
const FILTER_ALL = {
  all: 'activity.filter.all',
  readings: 'activity.filter.all_types',
  log: 'activity.filter.all_categories',
  devices: 'activity.filter.all_types',
} as const
const offeredTypes = computed(() => (props.tab === 'log' ? [] : (props.types ?? [])))
const offeredCategories = computed(() => (props.tab === 'readings' ? [] : props.logCategories))
const filterValue = computed(() => {
  const { type, category } = props.filters
  if (type) return offeredTypes.value.some(({ code }) => code === type) ? `type:${type}` : ''
  return offeredCategories.value.some(({ code }) => code === category) ? `category:${category}` : ''
})

function filterBy(value: string) {
  const [name, code] = value.split(':')
  visit(code ? { [name]: code } : {})
}

/**
 * The value of a list, "" ("All…") when it does not have it.
 */
function known(options: string[], value: string | null) {
  return value !== null && options.includes(value) ? value : ''
}

/**
 * A date being typed is valid on the way ("0002", then the 2nd of the
 * 21st): it is asked for with Enter or on leaving the field, and at once
 * when it is picked from the calendar.
 */
let typing = false
function onDateKey(event: KeyboardEvent) {
  const opensCalendar =
    [' ', 'F4'].includes(event.key) || (event.altKey && event.key === 'ArrowDown')
  if (event.key === 'Enter') goTo(event)
  else if (opensCalendar) typing = false
  else if (/^(\d|Backspace|Delete|ArrowUp|ArrowDown)$/.test(event.key)) typing = true
}

function onDateChange(event: Event) {
  if (!typing) goTo(event)
}

/**
 * Chrome sends a blur to the focused field that leaves the page.
 */
let leaving = false
onBeforeUnmount(() => {
  leaving = true
})

/**
 * An incomplete date reads as an empty one, but does not clear the field.
 */
function goTo(event: Event) {
  if (leaving) return
  const field = event.target as HTMLInputElement
  typing = false
  if (field.validity.badInput || field.value === (props.date ?? '')) return
  visit(given({ ...props.filters, date: field.value }))
}

const adding = ref(false)
const initialChoice = computed(() => {
  const category = known(
    props.logCategories.map(({ code }) => code),
    props.filters.category
  )
  return category || (props.tab === 'log' ? null : READING_CHOICE)
})

const editedId = ref<string | null>(null)
const editedEntry = computed(
  () =>
    props.days
      .flatMap(({ items }) => items)
      .find((item): item is EntryItem => item.kind === 'entry' && item.id === editedId.value) ??
    null
)

/**
 * Leaves the address of the edited reading, for the same tab, filters and
 * date.
 */
function closeReading() {
  router.get(
    { route: 'activity.index', routeParams: { id: props.vivarium.id } },
    props.tabs.find(({ tab }) => tab === props.tab)?.qs ?? {},
    { preserveScroll: true, preserveState: true }
  )
}
</script>

<template>
  <Head :title="t('activity.title')" />
  <!-- On mobile, room for the floating "Add" button at the end of the page -->
  <div class="flex flex-col gap-6" :class="{ 'pb-16 md:pb-0': !props.vivarium.isArchived }">
    <PageHeader :title="t('activity.title')">
      <template v-if="!props.vivarium.isArchived" #actions>
        <AddDialog
          v-model:open="adding"
          :vivarium="props.vivarium"
          :reading-fields="props.readingFields"
          :categories="props.logCategories"
          :dose-units="props.doseUnits"
          :initial-choice="initialChoice"
          :qs="writeQs"
          :product-suggestions="props.productSuggestions"
          :task-suggestions="props.taskSuggestions"
        />
      </template>
      <template v-if="chartType" #menu>
        <DropdownMenuItem as-child>
          <Link route="charts.show" :params="{ id: props.vivarium.id, code: chartType.code }"
            ><ChartLine />{{ t('activity.chart') }}</Link
          >
        </DropdownMenuItem>
      </template>
    </PageHeader>

    <div class="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
      <Tabs :model-value="props.tab" class="w-full md:w-auto">
        <TabsList class="w-full md:w-auto" :aria-label="t('activity.tabs.label')">
          <TabsTrigger v-for="option in props.tabs" :key="option.tab" :value="option.tab" as-child>
            <Link route="activity.index" :params="{ id: props.vivarium.id }" :qs="option.qs">{{
              t(`activity.tabs.${option.tab}`)
            }}</Link>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <template v-if="props.tab === 'devices'">
        <NativeSelect
          v-if="props.devices"
          id="activity-device"
          class="w-full md:w-fit"
          :aria-label="t('activity.filter.device')"
          :model-value="
            known(
              props.devices.map(({ id }) => id),
              props.filters.device
            )
          "
          @change="visit(given({ device: ($event.target as HTMLSelectElement).value }))"
        >
          <NativeSelectOption value="">{{ t('activity.filter.all_devices') }}</NativeSelectOption>
          <NativeSelectOption v-for="device in props.devices" :key="device.id" :value="device.id">
            {{ device.name }}
          </NativeSelectOption>
        </NativeSelect>
        <NativeSelect
          v-if="props.types"
          id="activity-type"
          class="w-full md:w-fit"
          :aria-label="t('activity.filter.type')"
          :model-value="
            known(
              props.types.map(({ code }) => code),
              props.filters.type
            )
          "
          @change="
            visit(
              given({
                device: props.filters.device,
                type: ($event.target as HTMLSelectElement).value,
              })
            )
          "
        >
          <NativeSelectOption value="">{{ t('activity.filter.all_types') }}</NativeSelectOption>
          <NativeSelectOption v-for="type in props.types" :key="type.code" :value="type.code">
            {{ typeLabel(type) }}
          </NativeSelectOption>
        </NativeSelect>
      </template>
      <NativeSelect
        v-else-if="offeredTypes.length > 0 || offeredCategories.length > 0 || filtered"
        id="activity-filter"
        class="w-full md:w-fit"
        :aria-label="t('activity.filter.label')"
        :model-value="filterValue"
        @change="filterBy(($event.target as HTMLSelectElement).value)"
      >
        <NativeSelectOption value="">{{ t(FILTER_ALL[props.tab]) }}</NativeSelectOption>
        <NativeSelectOptGroup v-if="offeredTypes.length > 0" :label="t('activity.filter.types')">
          <NativeSelectOption
            v-for="type in offeredTypes"
            :key="type.code"
            :value="`type:${type.code}`"
          >
            {{ typeLabel(type) }}
          </NativeSelectOption>
        </NativeSelectOptGroup>
        <NativeSelectOptGroup
          v-if="offeredCategories.length > 0"
          :label="t('activity.filter.categories')"
        >
          <NativeSelectOption
            v-for="category in offeredCategories"
            :key="category.code"
            :value="`category:${category.code}`"
          >
            {{ categoryLabel(category.code) }}
          </NativeSelectOption>
        </NativeSelectOptGroup>
      </NativeSelect>

      <label class="flex items-center gap-2 text-sm md:ml-auto">
        <span class="shrink-0 text-muted-foreground">{{ t('activity.go_to') }}</span>
        <Input
          id="activity-date"
          type="date"
          class="min-w-0 flex-1 md:w-auto md:flex-none"
          :model-value="props.date ?? ''"
          @keydown="onDateKey"
          @pointerdown="typing = false"
          @change="onDateChange"
          @blur="goTo"
        />
      </label>
    </div>

    <Empty v-if="props.days.length === 0" class="border border-dashed" data-empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><Inbox /></EmptyMedia>
        <EmptyTitle v-if="filtered">{{ t('activity.empty.filtered') }}</EmptyTitle>
        <template v-else>
          <EmptyTitle>{{ t(`activity.empty.${props.tab}.title`) }}</EmptyTitle>
          <EmptyDescription>{{ t(`activity.empty.${props.tab}.description`) }}</EmptyDescription>
        </template>
      </EmptyHeader>
      <EmptyContent v-if="!filtered && props.tab !== 'devices' && !props.vivarium.isArchived">
        <Button variant="outline" size="sm" data-empty-action @click="adding = true">{{
          t('log.add')
        }}</Button>
      </EmptyContent>
    </Empty>

    <section
      v-for="day in props.days"
      :key="day.date"
      class="grid gap-2 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-6"
      :data-day="day.date"
    >
      <h2 class="text-sm font-medium text-muted-foreground md:pt-3">
        {{ dayHeading(day.date, props.today) }}
      </h2>
      <ol class="min-w-0 divide-y rounded-lg border">
        <template v-for="item in day.items">
          <ReadingRow
            v-if="item.kind === 'reading'"
            :key="item.measuredAt"
            :vivarium="props.vivarium"
            :reading="item"
            :type="props.filters.type"
            :qs="writeQs"
          />
          <EntryRow
            v-else-if="item.kind === 'entry'"
            :key="item.id"
            :vivarium="props.vivarium"
            :entry="item"
            :qs="writeQs"
            @edit="editedId = item.id"
          />
          <DeviceDayRow
            v-else
            :key="`${item.device.id} ${item.measureType.code}`"
            :vivarium="props.vivarium"
            :date="day.date"
            :item="item"
            :types="props.types"
            :qs="writeQs"
          />
        </template>
      </ol>
    </section>

    <nav
      v-if="props.older || props.newer"
      class="flex items-center justify-between gap-2"
      :aria-label="t('activity.pagination.label')"
    >
      <Button v-if="props.newer" variant="outline" size="sm" as-child>
        <Link route="activity.index" :params="{ id: props.vivarium.id }" :qs="props.newer">{{
          t('activity.pagination.newer')
        }}</Link>
      </Button>
      <Button v-if="props.older" variant="outline" size="sm" class="ml-auto" as-child>
        <Link route="activity.index" :params="{ id: props.vivarium.id }" :qs="props.older">{{
          t('activity.pagination.older')
        }}</Link>
      </Button>
    </nav>

    <template v-if="!props.vivarium.isArchived">
      <EditLogEntryDialog
        :vivarium="props.vivarium"
        :entry="editedEntry"
        :categories="props.logCategories"
        :dose-units="props.doseUnits"
        :qs="writeQs"
        :product-suggestions="props.productSuggestions"
        :task-suggestions="props.taskSuggestions"
        @close="editedId = null"
      />
      <ResponsiveDialog
        :open="props.editedReading !== null"
        :title="t('measures.reading.edit_title')"
        @update:open="(open) => !open && closeReading()"
      >
        <ReadingForm
          v-if="props.editedReading"
          :key="props.editedReading.measuredAt"
          :vivarium="props.vivarium"
          :fields="props.editedFields"
          :reading="props.editedReading"
          :qs="writeQs"
          @cancel="closeReading"
        />
      </ResponsiveDialog>
    </template>
  </div>
</template>
