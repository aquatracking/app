<script setup lang="ts">
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useMeasures } from '~/composables/use_measures'
import type { ReadingItem } from '~/composables/use_activity'
import { LOG_ICONS, READING_CHOICE } from '~/composables/use_log'
import StatusMark from '~/components/activity/status_mark.vue'
import ReadingActions from '~/components/measures/reading_actions.vue'

/**
 * A reading of the activity (docs/features/20-activity.md): its values in
 * the order of the catalogue, and its note in full. Filtered by a
 * parameter, it stays whole: the parameter stands out, the other values
 * are greyed out but keep the mark of their status.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'isArchived'>
  reading: ReadingItem
  type: string | null
  qs: Record<string, string>
}>()

const { t } = useI18n()
const { formatTime } = useDates()
const { typeLabel, formatValue } = useMeasures()
</script>

<template>
  <li class="flex items-start gap-3 px-4 py-3" :data-reading="props.reading.measuredAt">
    <component
      :is="LOG_ICONS[READING_CHOICE]"
      class="mt-1 size-4 shrink-0 text-muted-foreground"
      aria-hidden="true"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <p class="flex flex-wrap items-baseline gap-x-2">
        <span class="font-medium">{{ t('log.reading') }}</span>
        <span class="text-sm text-muted-foreground"
          >{{ t('activity.reading.parameters', { count: props.reading.measures.length }) }} ·
          <time :datetime="props.reading.measuredAt">{{
            formatTime(props.reading.measuredAt)
          }}</time></span
        >
      </p>
      <dl class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <div
          v-for="measure in props.reading.measures"
          :key="measure.id"
          class="flex flex-wrap items-baseline gap-x-1.5"
          :class="{
            '-mx-1 rounded-sm px-1 ring-1 ring-primary/40': props.type === measure.measureType.code,
            'text-muted-foreground': props.type && props.type !== measure.measureType.code,
          }"
          :data-emphasis="
            props.type
              ? props.type === measure.measureType.code
                ? 'filtered'
                : 'muted'
              : undefined
          "
        >
          <dt
            class="text-sm"
            :class="
              props.type === measure.measureType.code
                ? 'font-medium text-foreground'
                : 'text-muted-foreground'
            "
          >
            {{ typeLabel(measure.measureType) }}
          </dt>
          <dd class="flex flex-wrap items-baseline gap-x-1.5">
            <span
              class="tabular-nums"
              :class="{
                'font-medium': !props.type,
                'font-semibold': props.type === measure.measureType.code,
              }"
              >{{ formatValue(measure.value, measure.measureType.decimals)
              }}<span v-if="measure.measureType.unit" class="text-sm font-normal"
                >&nbsp;{{ measure.measureType.unit }}</span
              ></span
            >
            <StatusMark :status="measure.status" class="self-center" />
          </dd>
        </div>
      </dl>
      <p
        v-if="props.reading.note"
        class="text-sm wrap-anywhere whitespace-pre-line"
        data-reading-note
      >
        {{ props.reading.note }}
      </p>
    </div>
    <ReadingActions
      v-if="!props.vivarium.isArchived"
      :vivarium="props.vivarium"
      :reading="props.reading"
      :qs="props.qs"
    />
  </li>
</template>
