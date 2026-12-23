<script setup lang="ts">
import { computed, type HTMLAttributes } from 'vue'
import { cn } from 'cn'
import { Badge } from '~/components/ui/badge'
import { useSchedule, type DueStatus } from '~/composables/use_schedule'
import { useTargetRanges, type TargetStatus } from '~/composables/use_target_ranges'
import { CircleCheck, Clock, Hourglass, OctagonAlert, TriangleAlert } from '@lucide/vue'

/**
 * State of a measure, against its target range ("on_target", "watch",
 * "alert") or its schedule ("due", "stale"): the only component that
 * knows their icons and colours (docs/ui.md). The colour never comes
 * alone, and the levels of the schedule stay neutral, in outline when
 * the measure is to be done, filled when its last value is stale.
 *
 * A badge, or a coloured text with "text" on a dense line. The slot
 * replaces the label.
 */
const props = defineProps<{
  state: TargetStatus | DueStatus
  text?: boolean
  class?: HTMLAttributes['class']
}>()

const STATES = {
  on_target: {
    icon: CircleCheck,
    text: 'text-status-on-target',
    badge: 'bg-status-on-target/10',
  },
  watch: { icon: TriangleAlert, text: 'text-status-watch', badge: 'bg-status-watch/10' },
  alert: { icon: OctagonAlert, text: 'text-status-alert', badge: 'bg-status-alert/10' },
  due: { icon: Clock, text: 'text-muted-foreground', badge: '' },
  stale: { icon: Hourglass, text: 'text-foreground', badge: '' },
} as const

const { statusLabel } = useTargetRanges()
const { dueLabel } = useSchedule()

const look = computed(() => STATES[props.state])
const label = computed(() =>
  props.state === 'due' || props.state === 'stale'
    ? dueLabel(props.state)
    : statusLabel(props.state)
)
const attribute = computed(() =>
  props.state === 'due' || props.state === 'stale'
    ? { 'data-due-status': props.state }
    : { 'data-status': props.state }
)
</script>

<template>
  <span
    v-if="props.text"
    v-bind="attribute"
    :class="cn('inline-flex items-center gap-1 text-sm font-medium', look.text, props.class)"
  >
    <component :is="look.icon" class="size-3.5 shrink-0" aria-hidden="true" />
    <slot>{{ label }}</slot>
  </span>
  <Badge
    v-else
    as="span"
    v-bind="attribute"
    :variant="props.state === 'due' ? 'outline' : 'secondary'"
    :class="cn(look.badge, look.text, props.class)"
  >
    <component :is="look.icon" aria-hidden="true" />
    <slot>{{ label }}</slot>
  </Badge>
</template>
