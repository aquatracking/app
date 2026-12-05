<script setup lang="ts">
import { Radio } from '@lucide/vue'
import { useI18n } from '~/composables/use_i18n'
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip'

/**
 * Marks a value sent by a sensor, named in a tooltip and for screen
 * readers (docs/features/12-sensors.md). Nothing for a reading.
 * "focusable", outside of a link, makes it a button that opens the
 * tooltip from the keyboard.
 */
const props = defineProps<{
  source: { source: 'manual' } | { source: 'device'; deviceName: string } | null
  focusable?: boolean
}>()

const { t } = useI18n()
</script>

<template>
  <Tooltip v-if="props.source?.source === 'device'">
    <TooltipTrigger as-child>
      <button
        v-if="props.focusable"
        type="button"
        class="inline-flex align-middle"
        :aria-label="t('charts.from_device', { name: props.source.deviceName })"
      >
        <Radio class="size-3.5" aria-hidden="true" />
      </button>
      <span
        v-else
        role="img"
        class="inline-flex align-middle"
        :aria-label="t('charts.from_device', { name: props.source.deviceName })"
      >
        <Radio class="size-3.5" aria-hidden="true" />
      </span>
    </TooltipTrigger>
    <TooltipContent>{{
      t('charts.from_device', { name: props.source.deviceName })
    }}</TooltipContent>
  </Tooltip>
</template>
