<script setup lang="ts">
import { ref } from 'vue'
import { ArrowDown, ArrowUp, Ellipsis, SlidersHorizontal, X } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useRouter } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import { useTargetRanges } from '~/composables/use_target_ranges'
import TargetRangeDialog from '~/components/tracked_measures/target_range_dialog.vue'
import RemoveTrackedMeasureDialog from '~/components/tracked_measures/remove_tracked_measure_dialog.vue'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

/**
 * Menu of a tracked measure (docs/features/05-tracked-measures.md): its
 * ranges, moving it up or down, and stopping to track it, at once
 * without a target range, after a confirmation with one
 * (docs/features/10-target-ranges.md).
 */
const props = defineProps<{
  vivariumId: string
  trackedMeasure: Data.TrackedMeasure
  first: boolean
  last: boolean
}>()
const editing = defineModel<boolean>('editing', { default: false })
const emit = defineEmits<{ move: [offset: number] }>()

const { t } = useI18n()
const { typeLabel } = useMeasures()
const { hasBounds } = useTargetRanges()
const router = useRouter()
const removing = ref(false)

function remove() {
  if (hasBounds(props.trackedMeasure.targetRange)) {
    removing.value = true
    return
  }
  router.delete(
    {
      route: 'tracked_measures.destroy',
      routeParams: { id: props.vivariumId, trackedMeasureId: props.trackedMeasure.id },
    },
    { preserveScroll: true }
  )
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="
          t('tracked_measures.actions', { name: typeLabel(props.trackedMeasure.measureType) })
        "
      >
        <Ellipsis />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="min-w-44">
      <DropdownMenuItem @select="editing = true">
        <SlidersHorizontal />{{ t('target_ranges.edit') }}
      </DropdownMenuItem>
      <DropdownMenuItem :disabled="props.first" @select="emit('move', -1)">
        <ArrowUp />{{ t('tracked_measures.menu.move_up') }}
      </DropdownMenuItem>
      <DropdownMenuItem :disabled="props.last" @select="emit('move', 1)">
        <ArrowDown />{{ t('tracked_measures.menu.move_down') }}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" @select="remove">
        <X />{{ t('tracked_measures.menu.remove') }}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
  <TargetRangeDialog
    v-model:open="editing"
    :vivarium-id="props.vivariumId"
    :tracked-measure="props.trackedMeasure"
  />
  <RemoveTrackedMeasureDialog
    v-if="hasBounds(props.trackedMeasure.targetRange)"
    v-model:open="removing"
    :vivarium-id="props.vivariumId"
    :tracked-measure="props.trackedMeasure"
  />
</template>
