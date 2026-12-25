<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import MeasureState from '~/components/measure_state.vue'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useVivarium } from '~/composables/use_vivarium'
import VivariumTank from '~/components/vivariums/vivarium_tank.vue'
import VivariumSharing from '~/components/vivariums/vivarium_sharing.vue'

/**
 * Card of a vivarium on the home page and on that of the archived ones
 * (docs/features/04-vivariums.md): its tank, its state, then the last
 * measure of its active sensors, its last reading and its sharing
 * (docs/features/19-interface-redesign.md, "Accueil"). From 1024 px, the
 * tank stands on its cabinet; below, a compact line, with its sharing
 * only among the last details. "heading" is the level of its name in the page.
 */
const props = withDefaults(
  defineProps<{ vivarium: Data.Vivarium.Variants['forCard']; heading?: 'h2' | 'h3' }>(),
  { heading: 'h3' }
)

const { t } = useI18n()
const { formatRelative } = useDates()
const { profileLabel, volumeLabel } = useVivarium()

/**
 * Tracked measures out of limits and to watch
 * (docs/features/10-target-ranges.md), without the zeros.
 */
const statuses = computed(() => {
  const { statusCounts } = props.vivarium
  return statusCounts
    ? (['alert', 'watch'] as const)
        .filter((status) => statusCounts[status] > 0)
        .map((status) => ({ status, count: statusCounts[status] }))
    : []
})
</script>

<template>
  <Link
    route="vivariums.show"
    :params="{ id: props.vivarium.id }"
    class="group/card grid h-full grid-cols-[7rem_minmax(0,1fr)] items-center gap-3.5 rounded-lg py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:flex lg:flex-col lg:items-stretch lg:gap-0 lg:rounded-drawer lg:py-0"
  >
    <div class="border-b-4 border-tray lg:border-b-0">
      <VivariumTank :vivarium="props.vivarium" size="small" />
    </div>
    <div
      class="flex min-w-0 flex-col transition-colors lg:cabinet lg:flex-1 lg:px-4.5 lg:pt-3.5 lg:pb-4 lg:group-hover/card:bg-accent/50"
    >
      <component :is="props.heading" class="truncate text-lg leading-snug font-semibold">{{
        props.vivarium.name
      }}</component>
      <p class="text-sm text-muted-foreground">
        {{ profileLabel(props.vivarium) }}
        <template v-if="props.vivarium.volumeLiters !== null">
          · {{ volumeLabel(props.vivarium.volumeLiters) }}
        </template>
      </p>
      <p v-if="props.vivarium.allOnTarget" class="mt-1.5 lg:mt-2.5" data-all-on-target>
        <MeasureState state="on_target" text>{{ t('target_ranges.all_on_target') }}</MeasureState>
      </p>
      <ul v-if="statuses.length > 0" class="mt-1.5 flex flex-wrap gap-x-3 lg:mt-2.5">
        <li v-for="{ status, count } in statuses" :key="status" class="flex">
          <MeasureState :state="status" text>{{
            t(`target_ranges.counts.${status}`, { count })
          }}</MeasureState>
        </li>
      </ul>
      <!-- Each detail but the first follows a middle dot -->
      <p
        class="mt-auto pt-2.5 text-sm text-muted-foreground max-lg:hidden *:not-first:before:content-['_·_']"
      >
        <span v-if="props.vivarium.lastDeviceMeasuredAt" data-last-device-measure>{{
          t('vivariums.last_device_measure', {
            when: formatRelative(props.vivarium.lastDeviceMeasuredAt, 'short'),
          })
        }}</span>
        <span>{{
          props.vivarium.lastMeasuredAt
            ? t('vivariums.last_reading', {
                when: formatRelative(props.vivarium.lastMeasuredAt, 'short'),
              })
            : t('vivariums.no_reading')
        }}</span>
        <VivariumSharing :vivarium="props.vivarium" />
      </p>
      <p class="text-sm text-muted-foreground empty:hidden lg:hidden">
        <VivariumSharing :vivarium="props.vivarium" />
      </p>
    </div>
  </Link>
</template>
