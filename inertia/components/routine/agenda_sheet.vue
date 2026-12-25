<script lang="ts">
import type { Data } from '@generated/data'

/**
 * Lines under the same date, or under "Overdue" or "No date".
 */
export interface AgendaGroup {
  label?: 'overdue' | 'undated'
  date?: string
  items: Data.AgendaItem[]
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Card } from '~/components/ui/card'
import { useI18n } from '~/composables/use_i18n'
import { agendaItemKey, daysBetween, useRoutine } from '~/composables/use_routine'
import type { WindowReturn } from '~/composables/use_window_return'
import AgendaRow from '~/components/routine/agenda_row.vue'

/**
 * A sheet of lines of what is to do, grouped by date
 * (docs/features/19-interface-redesign.md, "Lignes"): the date is in the
 * left margin, written once per day, and becomes the title of its group
 * on a narrow screen. Screen readers get the whole date, in one heading.
 * A single group without date nor label is a plain list.
 */
const props = defineProps<{
  groups: AgendaGroup[]
  /**
   * The local date of the user; null on an archived vivarium, whose
   * dates are not told from today.
   */
  today: string | null
  /**
   * The level of the headings: under that of the page, or of a section.
   */
  level: 2 | 3
  returnTo: WindowReturn
  withVivarium?: boolean
  tab?: 'routine' | 'planned'
  readOnly?: boolean
}>()
const emit = defineEmits<{
  done: [item: Data.AgendaItem]
  reading: [item: Data.AgendaItem]
  edit: [item: Data.AgendaItem]
}>()

const { t } = useI18n()
const { dayLabel, dateLabel, yearDateLabel, shortDayLabel, shortDate, shortMonth, dayName } =
  useRoutine()

/**
 * A date as each reads it: "full" for screen readers, "day" and "beside"
 * in the margin, "narrow" above the group on a narrow screen.
 */
function writeDate(date: string) {
  const offset = props.today === null ? null : daysBetween(props.today, date)
  // A year away or more, it would read as a date of this year
  const withYear = offset === null || Math.abs(offset) >= 365
  const day = Number(date.slice(8))
  if (offset === 1) {
    return {
      full: t('routine.agenda.tomorrow', { date: dateLabel(date) }),
      day,
      beside: t('routine.agenda.tomorrow_beside'),
      narrow: t('routine.agenda.tomorrow_narrow', { date: shortDate(date) }),
    }
  }
  const inWeek = offset !== null && offset > 1 && offset <= 7
  return {
    full: withYear ? yearDateLabel(date) : dayLabel(date),
    day,
    beside: inWeek ? dayName(date) : shortMonth(date, withYear),
    narrow: inWeek ? shortDayLabel(date) : shortDate(date, withYear),
  }
}

const groups = computed(() =>
  props.groups
    .filter(({ items }) => items.length > 0)
    .map((group) => {
      const isToday = !group.label && group.date !== undefined && group.date === props.today
      return {
        ...group,
        key: group.label ?? group.date ?? 'none',
        isToday,
        written: group.label || isToday || !group.date ? null : writeDate(group.date),
      }
    })
)
const plain = computed(() => groups.value.length === 1 && groups.value[0].key === 'none')
</script>

<template>
  <Card class="gap-0 py-0 text-base">
    <div
      v-for="group in groups"
      :key="group.key"
      class="border-t px-4 first:border-t-0 lg:pl-4.5"
      :class="{ 'lg:grid lg:grid-cols-[7.75rem_minmax(0,1fr)]': !plain }"
      :data-group="group.key"
      :data-day="group.label ? undefined : group.date"
    >
      <component
        :is="`h${props.level}`"
        v-if="group.written"
        class="pt-3 text-[0.9375rem] font-semibold"
        :class="
          group.items.every(({ kind }) => kind === 'projection' || kind === 'measures')
            ? 'lg:py-2.25'
            : 'lg:py-4'
        "
      >
        <span class="sr-only">{{ group.written.full }}</span>
        <span class="lg:hidden" aria-hidden="true">{{ group.written.narrow }}</span>
        <span class="flex items-baseline gap-2 max-lg:hidden" aria-hidden="true">
          <span class="min-w-8 text-2xl leading-[1.1] font-semibold tracking-tight">{{
            group.written.day
          }}</span>
          <span class="text-sm font-normal text-muted-foreground">{{ group.written.beside }}</span>
        </span>
      </component>
      <component
        :is="`h${props.level}`"
        v-else-if="group.label || group.isToday"
        class="flex flex-wrap items-baseline gap-x-1.5 pt-3 text-[0.9375rem] font-semibold lg:block lg:py-3.25"
      >
        {{ group.label ? t(`routine.agenda.${group.label}`) : t('routine.marks.today') }}
        <span
          v-if="group.isToday && group.date"
          class="text-sm font-normal text-muted-foreground lg:block"
          >{{ dateLabel(group.date) }}</span
        >
      </component>
      <ul
        :class="
          plain
            ? 'divide-y'
            : 'max-lg:-mt-0.5 max-lg:pb-1 lg:col-start-2 lg:[&>[data-calm]+[data-calm]]:border-t-0 lg:[&>li+li]:border-t'
        "
      >
        <AgendaRow
          v-for="item in group.items"
          :key="agendaItemKey(item)"
          :item="item"
          :with-vivarium="props.withVivarium"
          :tab="props.tab"
          :read-only="props.readOnly"
          :return-to="props.returnTo"
          @done="emit('done', item)"
          @reading="emit('reading', item)"
          @edit="emit('edit', item)"
        />
      </ul>
    </div>
  </Card>
</template>
