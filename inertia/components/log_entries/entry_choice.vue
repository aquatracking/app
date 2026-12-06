<script setup lang="ts">
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { LOG_ICONS, READING_CHOICE, useLog } from '~/composables/use_log'

/**
 * The choice at the top of the "Add" window (docs/features/13-log.md):
 * "Reading" when the window also enters readings, then the categories of
 * the log that apply to the vivarium. Null until one is chosen.
 */
const props = defineProps<{
  categories: Data.LogCategory[]
  withReading?: boolean
  /**
   * Accessible name of the group, "What do you want to add?" by default.
   */
  label?: string
}>()
const choice = defineModel<string | null>({ required: true })

const { t } = useI18n()
const { categoryLabel } = useLog()
</script>

<template>
  <div role="group" :aria-label="props.label ?? t('log.choice')" class="flex flex-wrap gap-2 px-1">
    <Button
      v-for="code in [
        ...(props.withReading ? [READING_CHOICE] : []),
        ...props.categories.map((category) => category.code),
      ]"
      :key="code"
      type="button"
      size="sm"
      :variant="choice === code ? 'default' : 'outline'"
      :aria-pressed="choice === code"
      :data-choice="code"
      @click="choice = code"
    >
      <component :is="LOG_ICONS[code]" aria-hidden="true" />{{ categoryLabel(code) }}
    </Button>
  </div>
</template>
