<script setup lang="ts">
import { Plus, TestTubeDiagonal } from '@lucide/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import DueMark from '~/components/charts/due_mark.vue'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'

/**
 * A line of a tracked measure due or stale (docs/features/15-routine.md,
 * "Lignes"): the icon of a reading, its label, its mark (the time from which it is to measure
 * when it is due later today), the age of its last value and, when it
 * is due and has a staleness, the time left before it is stale. "Reading"
 * opens the "Add" window on a reading, without leaving the page. On the
 * global agenda, with its vivarium.
 */
const props = defineProps<{
  measure: NonNullable<Data.AgendaItem['measure']>
  vivarium?: Data.Vivarium.Variants['forNavigation']
}>()
const emit = defineEmits<{ reading: [] }>()

const { t } = useI18n()
const { formatRelative, formatTime } = useDates()
</script>

<template>
  <li class="flex items-start gap-3 px-4 py-3" data-line="measure" :data-code="props.measure.code">
    <TestTubeDiagonal class="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <p class="flex flex-wrap items-center gap-2">
        <span class="font-medium">{{ t(`measure_types.${props.measure.code}.label`) }}</span>
        <DueMark v-if="props.measure.dueStatus" :status="props.measure.dueStatus" />
        <span v-else-if="props.measure.dueAt" class="text-sm text-muted-foreground" data-due-at>{{
          t('routine.row.due_at', { time: formatTime(props.measure.dueAt) })
        }}</span>
      </p>
      <p
        v-if="props.vivarium"
        class="flex items-center gap-1.5 text-sm text-muted-foreground"
        data-vivarium
      >
        <span class="flex size-4 shrink-0 overflow-hidden rounded-sm">
          <VivariumPicture :vivarium="props.vivarium" avatar />
        </span>
        <span class="truncate">{{ props.vivarium.name }}</span>
      </p>
      <p class="text-sm text-muted-foreground">
        <template v-if="props.measure.lastMeasuredAt">{{
          t('routine.row.last_value', { relative: formatRelative(props.measure.lastMeasuredAt) })
        }}</template>
        <template v-else>{{ t('routine.row.no_value') }}</template>
        <template v-if="props.measure.staleInDays !== null">
          ·
          <span data-stale-in>{{
            t('routine.row.stale_in', { days: props.measure.staleInDays })
          }}</span>
        </template>
      </p>
    </div>
    <Button variant="outline" size="sm" class="shrink-0" data-reading @click="emit('reading')">
      <Plus />{{ t('routine.row.reading') }}
    </Button>
  </li>
</template>
