<script setup lang="ts">
import { computed } from 'vue'
import { TestTubeDiagonal } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useRoutine } from '~/composables/use_routine'
import type { WindowReturn } from '~/composables/use_window_return'
import RoutineRow from '~/components/routine/routine_row.vue'
import MeasureRow from '~/components/routine/measure_row.vue'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'

/**
 * The agenda (docs/features/19-interface-redesign.md, "Onglet Agenda"):
 * what is due, the next 7 days that have a line, "Later", with the next
 * date only of each thing, then the planned entries without date. The
 * lines of the global agenda show their vivarium.
 */
const props = defineProps<{
  due: Data.AgendaItem[]
  week: Data.AgendaDay[]
  later: Data.AgendaDay[]
  undated: Data.AgendaItem[]
  global?: boolean
  returnTo: WindowReturn
}>()
const emit = defineEmits<{
  done: [item: Data.AgendaItem]
  edit: [item: Data.AgendaItem]
  reading: [vivarium: Data.AgendaItem['vivarium']]
}>()

const { t } = useI18n()
const { dayLabel, dateLabel, yearDateLabel } = useRoutine()

const sections = computed(() =>
  [
    { key: 'week', days: props.week },
    { key: 'later', days: props.later },
  ].filter(({ days }) => days.length > 0)
)

function heading(day: Data.AgendaDay) {
  if (day.offset === 1) return t('routine.agenda.tomorrow', { date: dateLabel(day.date) })
  return day.offset < 365 ? dayLabel(day.date) : yearDateLabel(day.date)
}

function measureTypes(item: Data.AgendaItem) {
  return (item.codes ?? []).map((code) => t(`measure_types.${code}.short`)).join(', ')
}

function key(item: Data.AgendaItem, index: number) {
  return `${item.kind}-${item.task?.id ?? item.entry?.id ?? item.measure?.code ?? item.vivarium.id}-${index}`
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <section class="flex flex-col gap-2" aria-labelledby="agenda-due" data-section="due">
      <h2 id="agenda-due" class="text-sm font-semibold">{{ t('routine.agenda.due') }}</h2>
      <p v-if="props.due.length === 0" class="text-sm text-muted-foreground" data-nothing-due>
        {{ t('routine.agenda.nothing_due') }}
      </p>
      <ul v-else class="divide-y rounded-lg border">
        <template v-for="(item, index) in props.due" :key="key(item, index)">
          <MeasureRow
            v-if="item.kind === 'measure' && item.measure"
            :measure="item.measure"
            :vivarium="props.global ? item.vivarium : undefined"
            @reading="emit('reading', item.vivarium)"
          />
          <RoutineRow
            v-else-if="item.kind === 'recurring' || item.kind === 'planned'"
            :kind="item.kind"
            :task="item.task"
            :entry="item.entry"
            :vivarium="props.global ? item.vivarium : undefined"
            :return-to="props.returnTo"
            @done="emit('done', item)"
            @edit="emit('edit', item)"
          />
        </template>
      </ul>
    </section>

    <section
      v-for="section in sections"
      :key="section.key"
      class="flex flex-col gap-4"
      :data-section="section.key"
    >
      <h2 class="text-sm font-semibold">{{ t(`routine.agenda.${section.key}`) }}</h2>
      <div
        v-for="day in section.days"
        :key="day.date"
        class="flex flex-col gap-2"
        :data-day="day.date"
      >
        <h3 class="text-sm font-medium text-muted-foreground">{{ heading(day) }}</h3>
        <ul class="divide-y rounded-lg border">
          <template v-for="(item, index) in day.items" :key="key(item, index)">
            <li
              v-if="item.kind === 'measures'"
              class="flex items-start gap-3 px-4 py-3"
              data-line="measures"
            >
              <TestTubeDiagonal
                class="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <p class="font-medium">{{ t('routine.row.measures') }}</p>
                <p
                  v-if="props.global"
                  class="flex items-center gap-1.5 text-sm text-muted-foreground"
                  data-vivarium
                >
                  <span class="flex size-4 shrink-0 overflow-hidden rounded-sm">
                    <VivariumPicture :vivarium="item.vivarium" />
                  </span>
                  <span class="truncate">{{ item.vivarium.name }}</span>
                </p>
                <p class="text-sm text-muted-foreground" data-details>{{ measureTypes(item) }}</p>
              </div>
            </li>
            <RoutineRow
              v-else-if="item.kind !== 'measure'"
              :kind="item.kind"
              :task="item.task"
              :entry="item.entry"
              :vivarium="props.global ? item.vivarium : undefined"
              in-day
              :return-to="props.returnTo"
              @done="emit('done', item)"
              @edit="emit('edit', item)"
            />
          </template>
        </ul>
      </div>
    </section>

    <section
      v-if="props.undated.length > 0"
      class="flex flex-col gap-2"
      aria-labelledby="agenda-undated"
      data-section="undated"
    >
      <h2 id="agenda-undated" class="text-sm font-semibold">{{ t('routine.agenda.undated') }}</h2>
      <ul class="divide-y rounded-lg border">
        <RoutineRow
          v-for="item in props.undated"
          :key="item.entry!.id"
          kind="planned"
          :entry="item.entry"
          :vivarium="props.global ? item.vivarium : undefined"
          :return-to="props.returnTo"
          @done="emit('done', item)"
          @edit="emit('edit', item)"
        />
      </ul>
    </section>
  </div>
</template>
