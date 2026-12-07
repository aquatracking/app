<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Card } from '~/components/ui/card'
import { Badge } from '~/components/ui/badge'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useVivarium } from '~/composables/use_vivarium'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'
import VivariumSharing from '~/components/vivariums/vivarium_sharing.vue'
import { DUE_ICONS, DUE_STATUSES } from '~/composables/use_schedule'
import { STATUS_COLORS, STATUS_ICONS } from '~/composables/use_target_ranges'

/**
 * Card of a vivarium on the home page and on that of the archived ones
 * (docs/features/04-vivariums.md).
 */
const props = defineProps<{ vivarium: Data.Vivarium.Variants['forCard'] }>()

const { t } = useI18n()
const { formatDate } = useDates()
const { profileLabel, ageLabel, volumeLabel } = useVivarium()

/**
 * Badges of the tracked measures out of limits and to watch
 * (docs/features/10-target-ranges.md), none when all is well. In the top
 * right corner of the picture, in an opaque container that keeps them
 * readable on a photo; after the name in the page, as read by screen
 * readers (docs/features/14-measure-schedule.md).
 */
const statuses = computed(() => {
  const { statusCounts } = props.vivarium
  return statusCounts
    ? (['alert', 'watch'] as const)
        .filter((status) => statusCounts[status] > 0)
        .map((status) => ({ status, count: statusCounts[status] }))
    : []
})

/**
 * Number of tracked measures of each level, the stale ones first: a
 * level without any is not written (docs/features/14-measure-schedule.md).
 */
const dueLevels = computed(() => {
  const { dueCounts } = props.vivarium
  return dueCounts
    ? DUE_STATUSES.filter((status) => dueCounts[status] > 0).map((status) => ({
        status,
        count: dueCounts[status],
      }))
    : []
})
</script>

<template>
  <Card
    class="h-full gap-0 overflow-hidden py-0 transition-[box-shadow,border-color] hover:border-primary/40 hover:shadow-md"
  >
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
          class="absolute top-2 right-2 flex gap-1 rounded-full border bg-background p-1"
        >
          <li v-for="{ status, count } in statuses" :key="status" :data-status="status">
            <Badge :class="STATUS_COLORS[status].badge">
              <component :is="STATUS_ICONS[status]" aria-hidden="true" />
              <span aria-hidden="true">{{ count }}</span>
              <span class="sr-only">{{ t(`target_ranges.counts.${status}`, { count }) }}</span>
            </Badge>
          </li>
        </ul>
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
          <ul v-if="dueLevels.length > 0" class="flex flex-wrap items-center gap-x-1.5">
            <li
              v-for="({ status, count }, index) in dueLevels"
              :key="status"
              class="inline-flex items-center gap-1"
              :data-due-status="status"
            >
              <span v-if="index > 0" aria-hidden="true">·</span>
              <component :is="DUE_ICONS[status]" class="size-3.5 shrink-0" aria-hidden="true" />
              <span aria-hidden="true">{{ t(`schedule.counts.${status}`, { count }) }}</span>
              <span class="sr-only">{{
                t(`schedule.counts.${status}_parameters`, { count })
              }}</span>
            </li>
          </ul>
          <span>{{
            props.vivarium.lastMeasuredAt
              ? t('vivariums.last_reading', { date: formatDate(props.vivarium.lastMeasuredAt) })
              : t('vivariums.no_reading')
          }}</span>
        </div>
      </div>
    </Link>
  </Card>
</template>
