<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Card } from '~/components/ui/card'
import MeasureState from '~/components/measure_state.vue'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useVivarium } from '~/composables/use_vivarium'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'
import VivariumSharing from '~/components/vivariums/vivarium_sharing.vue'

/**
 * Card of a vivarium on the home page and on that of the archived ones
 * (docs/features/04-vivariums.md): its state, then the last measure of
 * its active sensors, its last reading and its sharing
 * (docs/features/19-interface-redesign.md, "Accueil").
 */
const props = defineProps<{ vivarium: Data.Vivarium.Variants['forCard'] }>()

const { t } = useI18n()
const { formatRelative } = useDates()
const { profileLabel, ageLabel, volumeLabel } = useVivarium()

/**
 * Badges of the tracked measures out of limits and to watch
 * (docs/features/10-target-ranges.md), none when all is well. In the top
 * right corner of the picture, in an opaque container that keeps them
 * readable on a photo; after the name in the page, as read by screen
 * readers.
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
  <Card class="h-full gap-0 overflow-hidden py-0 transition-colors hover:border-input">
    <Link
      route="vivariums.show"
      :params="{ id: props.vivarium.id }"
      class="relative flex h-full flex-col"
    >
      <VivariumPicture :vivarium="props.vivarium" />
      <div class="flex flex-1 flex-col gap-1 p-4">
        <h2 class="truncate font-semibold">{{ props.vivarium.name }}</h2>
        <ul
          v-if="statuses.length > 0"
          class="absolute top-2 right-2 flex gap-1 rounded-lg border bg-background p-1"
        >
          <li v-for="{ status, count } in statuses" :key="status" class="flex">
            <MeasureState :state="status">
              <span aria-hidden="true">{{ count }}</span>
              <span class="sr-only">{{ t(`target_ranges.counts.${status}`, { count }) }}</span>
            </MeasureState>
          </li>
        </ul>
        <p v-if="props.vivarium.allOnTarget" class="text-sm" data-all-on-target>
          {{ t('target_ranges.all_on_target') }}
        </p>
        <p class="text-sm text-muted-foreground">{{ profileLabel(props.vivarium) }}</p>
        <p class="text-sm text-muted-foreground">
          <template v-if="props.vivarium.volumeLiters !== null">
            {{ volumeLabel(props.vivarium.volumeLiters) }} ·
          </template>
          {{ ageLabel(props.vivarium.startedOn) }}
        </p>
        <!-- The last reading always last, whether the vivarium is shared or not -->
        <div class="mt-auto flex flex-col gap-1 pt-3 text-xs text-muted-foreground">
          <VivariumSharing :vivarium="props.vivarium" />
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
        </div>
      </div>
    </Link>
  </Card>
</template>
