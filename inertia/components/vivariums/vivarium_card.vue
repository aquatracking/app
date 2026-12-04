<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Card } from '~/components/ui/card'
import { Badge } from '~/components/ui/badge'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useVivarium } from '~/composables/use_vivarium'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'
import VivariumSharing from '~/components/vivariums/vivarium_sharing.vue'
import { STATUS_COLORS, STATUS_ICONS } from '~/composables/use_target_ranges'

const props = defineProps<{ vivarium: Data.Vivarium.Variants['forCard'] }>()

const { t } = useI18n()
const { formatDate } = useDates()
const { profileLabel, ageLabel, volumeLabel } = useVivarium()

/**
 * Badges of the tracked measures out of limits and to watch
 * (docs/features/10-target-ranges.md), none when all is well.
 */
const STATUSES = ['alert', 'watch'] as const
</script>

<template>
  <Card
    class="h-full gap-0 overflow-hidden py-0 transition-[box-shadow,border-color] hover:border-primary/40 hover:shadow-md"
  >
    <Link route="vivariums.show" :params="{ id: props.vivarium.id }" class="flex h-full flex-col">
      <VivariumPicture :vivarium="props.vivarium" />
      <div class="flex flex-1 flex-col gap-1 p-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="truncate font-semibold">{{ props.vivarium.name }}</h2>
          <ul v-if="props.vivarium.statusCounts" class="flex shrink-0 gap-1">
            <template v-for="status in STATUSES" :key="status">
              <li v-if="props.vivarium.statusCounts[status] > 0" :data-status="status">
                <Badge :class="STATUS_COLORS[status].badge">
                  <component :is="STATUS_ICONS[status]" aria-hidden="true" />
                  <span aria-hidden="true">{{ props.vivarium.statusCounts[status] }}</span>
                  <span class="sr-only">{{
                    t(`target_ranges.counts.${status}`, {
                      count: props.vivarium.statusCounts[status],
                    })
                  }}</span>
                </Badge>
              </li>
            </template>
          </ul>
        </div>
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
