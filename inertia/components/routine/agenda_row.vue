<script setup lang="ts">
import { computed } from 'vue'
import { Check, Plus } from '@lucide/vue'
import type { Data } from '@generated/data'
import { LOG_ICONS } from '~/composables/use_log'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useRoutine } from '~/composables/use_routine'
import { useMeasures } from '~/composables/use_measures'
import type { WindowReturn } from '~/composables/use_window_return'
import DueMarkBadge from '~/components/routine/due_mark_badge.vue'
import RoutineActions from '~/components/routine/routine_actions.vue'

/**
 * A line of what is due, with the look of the redesign
 * (docs/features/19-interface-redesign.md, "Lignes"): on its left, the
 * round to check of a task or a planned entry ("done"), or the "+" of a
 * tracked measure ("reading"), then its title, what it is under it, and
 * the "⋯" menu of a task or a planned entry ("edit"). A task that cannot
 * be done has the icon of its category instead of the round. "Done" and
 * "+" open their window: nothing is saved by the first press.
 */
const props = defineProps<{ item: Data.AgendaItem; returnTo: WindowReturn }>()
const emit = defineEmits<{ done: []; reading: []; edit: [] }>()

const { t } = useI18n()
const { typeLabel } = useMeasures()
const { shortDate } = useRoutine()
const { formatRelative, formatTime } = useDates()

const template = computed(() => props.item.task ?? props.item.entry ?? null)
const canComplete = computed(() => !props.item.task || props.item.task.canComplete)

const mark = computed(() => {
  const due = template.value?.mark
  return due?.status === 'overdue' ? due : null
})

/**
 * The recurrence of a task; "Once" for a planned entry, or its date when
 * it is overdue.
 */
const details = computed(() => {
  const { task, entry } = props.item
  if (task) return task.summary
  return mark.value && entry?.dueOn
    ? t('routine.row.planned_on', { date: shortDate(entry.dueOn) })
    : t('routine.form.once')
})

/**
 * "Stale measure · last measured 2 months ago", "Due · never measured",
 * "Due · last measured 13 days ago · Stale in 2 days".
 */
const measureDetails = computed(() => {
  const { measure } = props.item
  if (!measure) return null
  const { dueStatus, dueAt, lastMeasuredAt, staleInDays } = measure
  const state =
    dueStatus === 'stale'
      ? t('routine.row.stale_measure')
      : dueStatus === 'due'
        ? t('schedule.status.due')
        : dueAt && t('routine.row.due_at', { time: formatTime(dueAt) })
  return [
    state,
    lastMeasuredAt
      ? t('routine.row.last_measure', { relative: formatRelative(lastMeasuredAt) })
      : t('routine.row.never_measured'),
    staleInDays !== null && t('routine.row.stale_in', { days: staleInDays }),
  ]
    .filter(Boolean)
    .join(' · ')
})

const ROUND =
  'group/round -ml-2.25 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
</script>

<template>
  <li
    v-if="props.item.measure"
    class="flex min-h-15 items-center gap-1 py-1.5"
    data-line="measure"
    :data-code="props.item.measure.code"
  >
    <button
      type="button"
      :class="ROUND"
      :aria-label="t('routine.row.reading_parameter', { parameter: typeLabel(props.item.measure) })"
      data-reading
      @click="emit('reading')"
    >
      <span
        class="flex size-6.5 items-center justify-center rounded-full border-[1.8px] border-dashed border-input text-primary transition-colors group-hover/round:border-solid group-hover/round:border-primary group-hover/round:bg-primary group-hover/round:text-primary-foreground"
      >
        <Plus class="size-3.75" aria-hidden="true" />
      </span>
    </button>
    <div class="min-w-0 flex-1">
      <p class="font-medium break-words" data-title>{{ typeLabel(props.item.measure) }}</p>
      <p class="text-sm break-words text-muted-foreground" data-details>{{ measureDetails }}</p>
    </div>
  </li>
  <li
    v-else-if="template"
    class="flex min-h-15 items-center gap-1 py-1.5"
    :data-line="props.item.kind"
    :data-id="template.id"
  >
    <button
      v-if="canComplete"
      type="button"
      :class="ROUND"
      :aria-label="t('routine.row.done_title', { title: template.title })"
      data-done
      @click="emit('done')"
    >
      <span
        class="flex size-6.5 items-center justify-center rounded-full border-[1.8px] border-input text-transparent transition-colors group-hover/round:border-primary group-hover/round:bg-primary group-hover/round:text-primary-foreground"
      >
        <Check class="size-3.75" stroke-width="3" aria-hidden="true" />
      </span>
    </button>
    <span
      v-else
      class="-ml-2.25 flex size-11 shrink-0 items-center justify-center text-muted-foreground"
      aria-hidden="true"
    >
      <component :is="LOG_ICONS[template.category]" class="size-4.5" />
    </span>
    <div class="min-w-0 flex-1">
      <p class="font-medium break-words" data-title>{{ template.title }}</p>
      <p class="flex items-center gap-2 text-sm text-muted-foreground">
        <DueMarkBadge v-if="mark" :mark="mark" short />
        <span class="truncate" data-details>{{ details }}</span>
      </p>
      <p
        v-if="template.comment"
        class="line-clamp-2 text-sm break-words whitespace-pre-line text-muted-foreground"
      >
        {{ template.comment }}
      </p>
      <p
        v-if="template.instructions"
        class="line-clamp-2 text-sm break-words whitespace-pre-line text-muted-foreground"
        data-instructions
      >
        {{ template.instructions }}
      </p>
    </div>
    <RoutineActions
      :id="template.id"
      :kind="props.item.entry ? 'planned' : 'recurring'"
      :vivarium-id="template.vivariumId"
      :title="template.title"
      :deletes-inhabitant="
        props.item.entry?.dropDeletesInhabitant ? props.item.entry.inhabitantName : null
      "
      :return-to="props.returnTo"
      @edit="emit('edit')"
    />
  </li>
</template>
