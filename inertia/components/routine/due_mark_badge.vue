<script setup lang="ts">
import { computed } from 'vue'
import { Badge } from '~/components/ui/badge'
import { useI18n } from '~/composables/use_i18n'
import { type DueMark, LONG_OVERDUE_DAYS, useRoutine } from '~/composables/use_routine'

/**
 * The mark of a recurring task or a planned entry
 * (docs/features/15-routine.md, "Marque"): "Overdue" a filled neutral
 * badge, solid and dark after 7 days, "Today" an outlined one, "In N
 * days" a secondary text without badge. Never the status colours, kept
 * for the target ranges (docs/ui.md).
 *
 * "short" on a narrow line: an overdue badge reads "retard 5 j", its
 * whole label being left to screen readers.
 */
const props = defineProps<{ mark: DueMark; short?: boolean }>()

const { t } = useI18n()
const { markLabel } = useRoutine()

const variant = computed(() => {
  if (props.mark.status === 'today') {
    return 'outline'
  }
  return props.mark.days > LONG_OVERDUE_DAYS ? 'solid' : 'secondary'
})
</script>

<template>
  <span
    v-if="props.mark.status === 'upcoming'"
    class="text-sm text-muted-foreground"
    :data-mark="props.mark.status"
    >{{ markLabel(props.mark) }}</span
  >
  <Badge v-else as="span" :variant="variant" :data-mark="props.mark.status">
    <template v-if="props.short && props.mark.status === 'overdue'"
      ><span aria-hidden="true">{{ t('routine.marks.late', { days: props.mark.days }) }}</span
      ><span class="sr-only">{{ markLabel(props.mark) }}</span></template
    >
    <template v-else>{{ markLabel(props.mark) }}</template>
  </Badge>
</template>
