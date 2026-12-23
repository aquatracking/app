<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import PageHeader from '~/components/page_header.vue'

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
</script>

<template>
  <Head :title="t('activity.title')" />
  <PageHeader :title="t('activity.title')" />
</template>
