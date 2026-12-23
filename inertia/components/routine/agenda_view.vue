<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import { TestTubeDiagonal } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useRoutine } from '~/composables/use_routine'
import type { WindowReturn } from '~/composables/use_window_return'
import RoutineRow from '~/components/routine/routine_row.vue'
import MeasureRow from '~/components/routine/measure_row.vue'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'

/**
 * The agenda (docs/features/15-routine.md, "Onglet Agenda"): what is
 * due, then the days to come from tomorrow that have a line, under
 * "This week", "Next week" and "Later". The next 4 weeks are loaded when
 * the bottom of the list shows, by a partial reload whose days the
 * server merges with those shown ("?slice="), up to 12 months after
 * today. Without network, "No connection" replaces the loading, and it
 * is tried again when the bottom shows again. The lines of the global
 * agenda show their vivarium.
 */
const props = defineProps<{
  due: Data.AgendaItem[]
  days: Data.AgendaDay[]
  next: number | null
  limit: string
  global?: boolean
  returnTo: WindowReturn
}>()
const emit = defineEmits<{
  done: [item: Data.AgendaItem]
  edit: [item: Data.AgendaItem]
  reading: [vivariumId: string]
}>()

const { t } = useI18n()
const { dayLabel, dateLabel, yearDateLabel } = useRoutine()

/**
 * Days after today of the end of "This week" and of "Next week".
 */
const THIS_WEEK = 7
const NEXT_WEEK = 14

const sections = computed(() =>
  (
    [
      ['this_week', (offset: number) => offset <= THIS_WEEK],
      ['next_week', (offset: number) => offset > THIS_WEEK && offset <= NEXT_WEEK],
      ['later', (offset: number) => offset > NEXT_WEEK],
    ] as const
  )
    .map(([group, within]) => ({
      key: group,
      days: props.days.filter(({ offset }) => within(offset)),
    }))
    .filter(({ days }) => days.length > 0)
)

function heading(day: Data.AgendaDay) {
  return day.offset === 1
    ? t('routine.agenda.tomorrow', { date: dateLabel(day.date) })
    : dayLabel(day.date)
}

function measureTypes(item: Data.AgendaItem) {
  return (item.codes ?? []).map((code) => t(`measure_types.${code}.short`)).join(', ')
}

function key(item: Data.AgendaItem, index: number) {
  return `${item.kind}-${item.task?.id ?? item.entry?.id ?? item.measure?.code ?? item.vivarium.id}-${index}`
}

const loading = ref(false)
const offline = ref(false)
const sentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | undefined

function loadNext() {
  if (props.next === null || loading.value) return
  loading.value = true
  offline.value = false
  router.reload({
    only: ['agendaDays', 'agendaNext'],
    data: { slice: props.next },
    preserveUrl: true,
    onNetworkError: () => {
      offline.value = true
      return false
    },
    onSuccess: () => {
      /**
       * The marker may still be visible after a short slice: observed
       * again, it is reported at once and loads the next one.
       */
      nextTick(() => {
        if (observer && sentinel.value) {
          observer.unobserve(sentinel.value)
          observer.observe(sentinel.value)
        }
      })
    },
    onFinish: () => {
      loading.value = false
    },
  })
}

onMounted(() => {
  observer = new IntersectionObserver((entries) => {
    if (entries.some(({ isIntersecting }) => isIntersecting)) loadNext()
  })
  if (sentinel.value) observer.observe(sentinel.value)
})
watch(sentinel, (element, previous) => {
  if (previous) observer?.unobserve(previous)
  if (element) observer?.observe(element)
})
onBeforeUnmount(() => observer?.disconnect())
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
            @reading="emit('reading', item.vivarium.id)"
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
                    <VivariumPicture :vivarium="item.vivarium" avatar />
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

    <div
      v-if="props.next !== null"
      ref="sentinel"
      class="py-4 text-center text-sm text-muted-foreground"
      data-more
    >
      <span v-if="offline" role="status">{{ t('routine.agenda.offline') }}</span>
      <span v-else>{{ t('routine.agenda.loading') }}</span>
    </div>
    <p v-else class="text-center text-sm text-muted-foreground" data-limit>
      {{ t('routine.agenda.limit', { date: yearDateLabel(props.limit) }) }}
    </p>
  </div>
</template>
