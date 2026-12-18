<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useRoutine } from '~/composables/use_routine'
import type { InhabitantOption } from '~/composables/use_population'
import { preselectCompletion, type Completion } from '#helpers/completion'
import { Field, FieldDescription, FieldError, FieldLabel } from '~/components/ui/field'
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from '~/components/ui/native-select'

type TaskOption = Data.RecurringTask.Variants['forOption']
type PlannedOption = Data.PlannedEntry.Variants['forOption']

/**
 * The "Completes" field of the form of a log entry
 * (docs/features/15-routine.md): "None", then the recurring tasks of the
 * category on the vivarium ("Routine") and, for a new entry, its planned
 * entries ("Planned"). Shown only when there is one. The options are
 * those the page received ("recurringTaskOptions",
 * "plannedEntryOptions").
 *
 * Set by "Done" ("fixed"), it does not change. Otherwise, for a new
 * entry, it is preselected from what is entered, among the tasks in
 * progress and the planned entries due, as long as the user has not
 * chosen; the preselection is shown under the field. For an edited
 * entry, it shows its link, without preselection.
 *
 * The options are those of the opening of the window: a live update of
 * the page (docs/features/16-live-updates.md) changes neither the
 * options, nor the preselection, nor the choice. A task or a planned
 * entry completed or deleted elsewhere meanwhile is refused on sending.
 */
const props = defineProps<{
  vivariumId: string
  category: string
  entry?: Data.LogEntry
  fixed?: Completion
  /**
   * What is entered: the product, the task, the inhabitant and the
   * movement.
   */
  productName: string
  task: string
  inhabitantId?: string
  movement?: string
  errors: Record<string, string | undefined>
}>()

const { t } = useI18n()
const { shortDate } = useRoutine()
const page = usePage<{
  recurringTaskOptions?: TaskOption[]
  plannedEntryOptions?: PlannedOption[]
  inhabitantOptions?: InhabitantOption[]
}>()

const taskOptions = page.props.recurringTaskOptions ?? []
const plannedOptions = page.props.plannedEntryOptions ?? []

const linkedId = computed(() =>
  props.entry && props.entry.category === props.category ? props.entry.recurringTaskId : null
)

const tasks = computed(() =>
  taskOptions.filter(
    (task) =>
      task.vivariumId === props.vivariumId &&
      task.category === props.category &&
      (!task.ended || task.id === linkedId.value || task.id === props.fixed?.id)
  )
)
const planned = computed(() =>
  props.entry
    ? []
    : plannedOptions.filter(
        (entry) => entry.vivariumId === props.vivariumId && entry.category === props.category
      )
)

const value = (completion: Completion | null) =>
  completion ? `${completion.kind}:${completion.id}` : ''

/**
 * Whether the inhabitant entered is a planned one: its arrivals and
 * births planned are preselected whatever their date
 * (docs/features/18-planned-inhabitants.md, "Journal").
 */
const inhabitantPlanned = computed(
  () =>
    (page.props.inhabitantOptions ?? []).find(({ id }) => id === props.inhabitantId)?.planned ??
    false
)

/**
 * The candidate that what is entered designates (app/helpers/completion.ts, shared with the tests).
 */
const preselected = computed((): Completion | null =>
  props.entry || props.fixed
    ? null
    : preselectCompletion({
        category: props.category,
        tasks: tasks.value,
        planned: planned.value.map((entry) => ({
          ...entry,
          due: entry.mark !== null && entry.mark.status !== 'upcoming',
        })),
        task: props.task,
        productName: props.productName,
        inhabitantId: props.inhabitantId,
        inhabitantPlanned: inhabitantPlanned.value,
        movement: props.movement,
      })
)

const touched = ref(false)
const chosen = ref(
  value(props.fixed ?? (linkedId.value ? { kind: 'recurring', id: linkedId.value } : null))
)
watch(
  preselected,
  (completion) => {
    if (!touched.value && !props.fixed && !props.entry) chosen.value = value(completion)
  },
  { immediate: true }
)

const selected = computed(() => {
  const [kind, id] = chosen.value.split(':')
  return kind && id ? { kind, id } : null
})

const shown = computed(
  () => props.fixed !== undefined || tasks.value.length > 0 || planned.value.length > 0
)
const error = computed(() => props.errors.recurringTaskId ?? props.errors.plannedEntryId)
</script>

<template>
  <Field v-if="shown" :data-invalid="!!error" data-completes>
    <FieldLabel for="log-completes">{{ t('routine.completes.label') }}</FieldLabel>
    <NativeSelect
      id="log-completes"
      v-model="chosen"
      class="w-full"
      :disabled="props.fixed !== undefined"
      :aria-invalid="!!error"
      @change="touched = true"
    >
      <NativeSelectOption value="">{{ t('routine.completes.none') }}</NativeSelectOption>
      <NativeSelectOptGroup v-if="tasks.length > 0" :label="t('routine.completes.routine')">
        <NativeSelectOption
          v-for="option in tasks"
          :key="option.id"
          :value="value({ kind: 'recurring', id: option.id })"
          >{{ option.title }}</NativeSelectOption
        >
      </NativeSelectOptGroup>
      <NativeSelectOptGroup v-if="planned.length > 0" :label="t('routine.completes.planned')">
        <NativeSelectOption
          v-for="option in planned"
          :key="option.id"
          :value="value({ kind: 'planned', id: option.id })"
          >{{
            option.dueOn ? `${option.title} · ${shortDate(option.dueOn)}` : option.title
          }}</NativeSelectOption
        >
      </NativeSelectOptGroup>
    </NativeSelect>
    <input
      v-if="selected?.kind === 'recurring'"
      type="hidden"
      name="recurringTaskId"
      :value="selected.id"
    />
    <input
      v-if="selected?.kind === 'planned'"
      type="hidden"
      name="plannedEntryId"
      :value="selected.id"
    />
    <FieldDescription v-if="!touched && preselected && chosen !== ''" data-preselected>{{
      t('routine.completes.preselected')
    }}</FieldDescription>
    <FieldError :errors="[error]" />
  </Field>
</template>
