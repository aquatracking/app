<script setup lang="ts">
import { computed } from 'vue'
import { Check, Plus, Repeat, TestTubeDiagonal } from '@lucide/vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { LOG_ICONS } from '~/composables/use_log'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useNow } from '~/composables/use_now'
import { dateIn } from '~/composables/use_vivarium'
import { agendaItemKey, daysBetween, useRoutine } from '~/composables/use_routine'
import { useMeasures } from '~/composables/use_measures'
import type { WindowReturn } from '~/composables/use_window_return'
import AgendaRowTexts from '~/components/routine/agenda_row_texts.vue'
import DueMarkBadge from '~/components/routine/due_mark_badge.vue'
import RoutineActions from '~/components/routine/routine_actions.vue'
import VivariumMini from '~/components/vivariums/vivarium_mini.vue'

/**
 * A line of what is to do, with the look of the redesign
 * (docs/features/19-interface-redesign.md, "Lignes"): on its left, the
 * round to check of a task or a planned entry ("done"), or the "+" of a
 * tracked measure ("reading"), then its title, what it is under it, how
 * late it is, and the "⋯" menu of a task or a planned entry ("edit"). A
 * task that cannot be done has the icon of its category instead of the
 * round. "Done" and "+" open their window: nothing is saved by the first
 * press.
 *
 * A projection and the measures of a coming day are calm: in grey, with
 * an icon that says what they are, without action.
 */
const props = defineProps<{
  item: Data.AgendaItem
  returnTo: WindowReturn
  /**
   * In the narrow block of the dashboard: how late it is stands before
   * the details, on their line.
   */
  compact?: boolean
  /**
   * In "Planned", on the population and on the page of an inhabitant: its
   * date stands on the line, under its title.
   */
  dated?: boolean
  /**
   * On the population: the displayed name of its inhabitant, in its
   * title, is a link to its page (docs/features/18-planned-inhabitants.md).
   */
  linkInhabitant?: boolean
  /**
   * On the global agenda, with its vivarium.
   */
  withVivarium?: boolean
  /**
   * On the "Routine" and "Planned" tabs, the texts are whole; on
   * "Routine", the line has the icon of its category, without "Done", and
   * tells when the task was last done and when it ended.
   */
  tab?: 'routine' | 'planned'
  /**
   * On an archived vivarium, without action.
   */
  readOnly?: boolean
}>()
const emit = defineEmits<{ done: []; reading: []; edit: [] }>()

const { t } = useI18n()
const { typeLabel } = useMeasures()
const { shortDate, dateLabel, dayLabel, yearDateLabel } = useRoutine()
const page = usePage()
const now = useNow()
const { formatRelative, formatTime } = useDates()

const template = computed(() => props.item.task ?? props.item.entry ?? null)
const calm = computed(() => props.item.kind === 'projection' || props.item.kind === 'measures')
const hasMenu = computed(() => template.value !== null && !calm.value && !props.readOnly)

const canComplete = computed(
  () =>
    hasMenu.value && props.tab !== 'routine' && (!props.item.task || props.item.task.canComplete)
)
const action = computed(() => {
  if (props.item.measure) {
    return {
      name: 'reading' as const,
      label: t('routine.row.reading_parameter', { parameter: typeLabel(props.item.measure) }),
    }
  }
  return canComplete.value && template.value
    ? {
        name: 'done' as const,
        label: t('routine.row.done_title', { title: template.value.title }),
      }
    : null
})
function act() {
  if (action.value?.name === 'reading') emit('reading')
  else emit('done')
}

const icon = computed(() => {
  if (props.item.kind === 'projection') return Repeat
  return template.value ? LOG_ICONS[template.value.category] : TestTubeDiagonal
})

const title = computed(() => {
  if (props.item.measure) return typeLabel(props.item.measure)
  return template.value?.title ?? t('routine.row.measures')
})

/**
 * The title cut around the displayed name of its inhabitant, when it is
 * a link: null otherwise.
 */
const titleParts = computed(() => {
  const name = template.value?.inhabitantName
  if (!props.linkInhabitant || !template.value?.inhabitantId || !name) return null
  // The title is « movement or category · name[ · quantity] »: the name
  // follows the first separator, and may itself contain one.
  const at = title.value.indexOf(' · ') + ' · '.length
  const rest = title.value.slice(at)
  if (at < ' · '.length || !(rest === name || rest.startsWith(`${name} · `))) return null
  return { before: title.value.slice(0, at), name, after: rest.slice(name.length) }
})

/**
 * "Aujourd'hui", "Lundi 21 décembre", with its year when it is a year
 * away or more. Null without a date.
 */
const date = computed(() => {
  const dueOn = template.value?.dueOn
  if (!dueOn) return null
  if (template.value?.mark?.status === 'today') return t('routine.marks.today')
  const days = daysBetween(dateIn(now.value, page.props.timezone), dueOn)
  return Math.abs(days) >= 365 ? yearDateLabel(dueOn) : dayLabel(dueOn)
})

const mark = computed(() => {
  const due = template.value?.mark
  return due?.status === 'overdue' ? due : null
})

/**
 * "Stale measure · last measured 2 months ago", "Due · never measured",
 * "Due · last measured 13 days ago · Stale in 2 days".
 */
function measureDetails(measure: NonNullable<Data.AgendaItem['measure']>) {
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
}

/**
 * The recurrence of a task; "Once" for a planned entry, or its date when
 * it is overdue; what a measure is waiting for, or the parameters to
 * measure on a day.
 */
const details = computed(() => {
  const { task, entry, measure, codes } = props.item
  if (measure) return measureDetails(measure)
  if (codes) return codes.map((code) => typeLabel({ code })).join(', ')
  if (task) return task.summary
  return mark.value && entry?.dueOn
    ? t('routine.row.planned_on', { date: shortDate(entry.dueOn) })
    : t('routine.form.once')
})

const doneTask = computed(() => (props.tab === 'routine' ? props.item.task : null))
</script>

<template>
  <li
    class="flex items-center gap-1 py-1.5"
    :class="calm ? 'min-h-11 text-muted-foreground' : 'min-h-15'"
    :data-id="template?.id"
    :data-code="props.item.measure?.code"
    :data-calm="calm ? '' : undefined"
    :data-row-key="action || hasMenu ? agendaItemKey(props.item) : undefined"
    :data-line="props.item.kind"
  >
    <button
      v-if="action"
      type="button"
      class="group/round -ml-2.25 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      :aria-label="action.label"
      v-bind="{ [`data-${action.name}`]: '' }"
      @click="act"
    >
      <span
        class="flex size-6.5 items-center justify-center rounded-full border-[1.8px] border-input transition-colors group-hover/round:border-primary group-hover/round:bg-primary group-hover/round:text-primary-foreground"
        :class="
          action.name === 'reading'
            ? 'border-dashed text-primary group-hover/round:border-solid'
            : 'text-transparent'
        "
      >
        <Plus v-if="action.name === 'reading'" class="size-3.75" aria-hidden="true" />
        <Check v-else class="size-3.75" stroke-width="3" aria-hidden="true" />
      </span>
    </button>
    <span
      v-else
      class="-ml-2.25 flex size-11 shrink-0 items-center justify-center text-muted-foreground"
      :class="{ '-my-1.5': calm }"
      v-bind="
        props.item.kind === 'projection'
          ? { 'role': 'img', 'aria-label': t('routine.agenda.projection') }
          : { 'aria-hidden': true }
      "
    >
      <component :is="icon" class="size-4.5" aria-hidden="true" />
    </span>

    <div class="min-w-0 flex-1 lg:flex lg:items-center lg:gap-2.5">
      <div class="min-w-0 lg:flex-1">
        <p v-if="titleParts" class="font-medium break-words text-pretty" data-title>
          {{ titleParts.before
          }}<Link
            route="inhabitants.show"
            :params="{ id: template!.vivariumId, inhabitantId: template!.inhabitantId! }"
            class="relative rounded-sm underline underline-offset-4 outline-none after:absolute after:-inset-y-2.5 after:inset-x-0 focus-visible:ring-3 focus-visible:ring-ring/50"
            >{{ titleParts.name }}</Link
          >{{ titleParts.after }}
        </p>
        <p v-else class="break-words text-pretty" :class="{ 'font-medium': !calm }" data-title>
          {{ title }}
        </p>
        <template v-if="props.dated">
          <p v-if="date || props.item.entry" class="flex flex-wrap items-center gap-x-2 text-sm">
            <span :class="date ? 'font-semibold' : 'text-muted-foreground'" data-date>{{
              date ?? t('routine.row.no_date')
            }}</span>
            <DueMarkBadge v-if="mark" :days="mark.days" />
          </p>
          <p v-if="props.item.task" class="text-sm break-words text-muted-foreground" data-details>
            {{ props.item.task.summary }}
          </p>
        </template>
        <p v-else-if="props.compact" class="flex items-center gap-2 text-sm text-muted-foreground">
          <DueMarkBadge v-if="mark" :days="mark.days" />
          <span :class="props.item.measure ? 'break-words' : 'truncate'" data-details>{{
            details
          }}</span>
        </p>
        <p v-else class="text-sm break-words text-muted-foreground">
          <span data-details>{{ details }}</span>
          <template v-if="doneTask">
            ·
            <span data-last-done>{{
              doneTask.lastDoneOn
                ? t('routine.row.last_done', { date: dateLabel(doneTask.lastDoneOn) })
                : t('routine.row.never')
            }}</span>
            <template v-if="doneTask.ended && doneTask.endedOn">
              ·
              <span data-ended>{{
                t('routine.row.ended_on', { date: dateLabel(doneTask.endedOn) })
              }}</span>
            </template>
          </template>
        </p>
        <AgendaRowTexts
          v-if="template"
          :comment="template.comment"
          :instructions="template.instructions"
          :clamped="!props.tab"
        />
      </div>
      <p
        v-if="props.withVivarium"
        class="flex items-center gap-2 text-sm text-muted-foreground lg:order-last lg:w-47.5 lg:shrink-0"
        data-vivarium
      >
        <VivariumMini :vivarium="props.item.vivarium" class="size-5.5 max-lg:hidden" />
        <span class="truncate">{{ props.item.vivarium.name }}</span>
      </p>
      <p v-if="mark && !props.compact && !props.dated" class="flex shrink-0 max-lg:mt-0.75">
        <DueMarkBadge :days="mark.days" />
      </p>
    </div>

    <RoutineActions
      v-if="hasMenu && template"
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
    <!-- As wide as the menu, so that the vivariums stay aligned from line to line -->
    <span v-else-if="props.withVivarium" class="w-7.5 shrink-0 max-lg:hidden" />
  </li>
</template>
