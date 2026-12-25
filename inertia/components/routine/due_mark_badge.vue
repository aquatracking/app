<script setup lang="ts">
import { Badge } from '~/components/ui/badge'
import { useI18n } from '~/composables/use_i18n'
import { LONG_OVERDUE_DAYS } from '~/composables/use_routine'

/**
 * How late a recurring task or a planned entry is
 * (docs/features/15-routine.md, "Marque"): "retard 5 j", its whole label
 * being left to screen readers, a filled neutral badge, solid and dark
 * after 7 days. Never the status colours, kept for the target ranges
 * (docs/ui.md).
 */
const props = defineProps<{ days: number }>()

const { t } = useI18n()
</script>

<template>
  <Badge
    as="span"
    :variant="props.days > LONG_OVERDUE_DAYS ? 'solid' : 'secondary'"
    data-mark="overdue"
  >
    <span aria-hidden="true">{{ t('routine.marks.late', { days: props.days }) }}</span><span
      class="sr-only"
      >{{ t('routine.marks.overdue', { days: props.days }) }}</span
    >
  </Badge>
</template>
