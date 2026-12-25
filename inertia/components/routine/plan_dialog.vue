<script setup lang="ts">
import { computed } from 'vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import PlanForm from '~/components/routine/plan_form.vue'
import { provideWindowData } from '~/composables/use_window_data'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import type { WindowReturn } from '~/composables/use_window_return'

/**
 * A recurring task or a planned entry being edited.
 */
export type PlanEditing =
  | { kind: 'recurring'; template: Data.RecurringTask }
  | { kind: 'planned'; template: Data.PlannedEntry }

/**
 * The window that edits a recurring task or a planned entry
 * (docs/features/15-routine.md, "Fenêtre « Prévoir »"). "Add" plans one.
 */
const props = defineProps<{
  /**
   * Today for the user ("YYYY-MM-DD"), from the server.
   */
  today: string
  editing: PlanEditing | null
  returnTo: WindowReturn
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()

provideWindowData(() => (open.value && props.editing?.template.vivariumId) || null)

const title = computed(() =>
  props.editing?.kind === 'recurring' ? t('routine.form.edit_task') : t('routine.form.edit_planned')
)
</script>

<template>
  <ResponsiveDialog v-model:open="open" :title="title">
    <PlanForm
      v-if="open && props.editing"
      :vivarium-id="props.editing.template.vivariumId"
      :today="props.today"
      :editing="props.editing"
      :return-to="props.returnTo"
      @success="open = false"
      @cancel="open = false"
    />
  </ResponsiveDialog>
</template>
