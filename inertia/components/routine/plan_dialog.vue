<script setup lang="ts">
import { computed, ref, watch } from 'vue'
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
 * A vivarium the window can plan on.
 */
export interface PlanVivarium {
  id: string
  name: string
}

/**
 * The window that edits a recurring task or a planned entry
 * (docs/features/15-routine.md, "Fenêtre « Prévoir »"), and that plans one
 * from the global agenda, starting with the choice of the vivarium. On a
 * vivarium, "Add" plans.
 */
const props = defineProps<{
  vivariums: PlanVivarium[]
  /**
   * Today for the user ("YYYY-MM-DD"), from the server.
   */
  today: string
  editing: PlanEditing | null
  /**
   * With several vivariums (global agenda), the "Tank" field.
   */
  chooseVivarium?: boolean
  returnTo: WindowReturn
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()

const vivariumId = ref('')
watch(
  open,
  () => {
    vivariumId.value =
      props.editing?.template.vivariumId ??
      (props.vivariums.length === 1 ? props.vivariums[0].id : '')
  },
  { immediate: true }
)
provideWindowData(() => (open.value && vivariumId.value) || null)

const title = computed(() =>
  props.editing?.kind === 'recurring'
    ? t('routine.form.edit_task')
    : props.editing?.kind === 'planned'
      ? t('routine.form.edit_planned')
      : t('routine.form.title')
)
</script>

<template>
  <ResponsiveDialog v-model:open="open" :title="title">
    <PlanForm
      v-if="open"
      v-model:vivarium-id="vivariumId"
      :vivariums="props.vivariums"
      :today="props.today"
      :editing="props.editing"
      :choose-vivarium="props.chooseVivarium"
      :return-to="props.returnTo"
      @success="open = false"
      @cancel="open = false"
    />
  </ResponsiveDialog>
</template>
