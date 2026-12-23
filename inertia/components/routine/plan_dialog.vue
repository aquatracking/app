<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Input } from '~/components/ui/input'
import UnitInput from '~/components/unit_input.vue'
import { Button } from '~/components/ui/button'
import { DialogFooter } from '~/components/ui/dialog'
import { Checkbox } from '~/components/ui/checkbox'
import { Textarea } from '~/components/ui/textarea'
import { useI18n } from '~/composables/use_i18n'
import { useLog } from '~/composables/use_log'
import SuggestionInput from '~/components/suggestion_input.vue'
import InhabitantFields from '~/components/inhabitants/inhabitant_fields.vue'
import type { InhabitantOption } from '~/composables/use_population'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
import { type RoutineReturn, returnQs, useRoutine } from '~/composables/use_routine'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '~/components/ui/field'

/**
 * A recurring task or a planned entry being edited.
 */
export type PlanEditing =
  | { kind: 'recurring'; template: Data.RecurringTask }
  | { kind: 'planned'; template: Data.PlannedEntry }

/**
 * A vivarium the window can plan on, with the categories of its log.
 */
export interface PlanVivarium {
  id: string
  name: string
  categoryCodes: string[]
}

/**
 * The "Plan" window (docs/features/15-routine.md, "Fenêtre « Prévoir »"):
 * the category, its fields and the comment, all optional but the
 * comment of a note, with the suggestions of the log, and the
 * instructions, never copied to the log entry; then "When":
 * "Once", with an optional date, or "Regularly", with its recurrence, a
 * start and an optional end, and its summary written as it is entered.
 * Neither the next date nor the number of dates: they are the server's.
 * "Edit" opens it filled from the page: a task keeps its category and
 * stays recurring, a planned entry stays "Once". On the global agenda,
 * it starts with the "Tank" field, and stays empty until one is chosen.
 *
 * A planned inhabitant (docs/features/18-planned-inhabitants.md) is
 * offered "Once" only: "Regularly" empties it. The arrival or birth
 * planned of a planned inhabitant is edited without the category, its
 * inhabitant shown and not modifiable.
 */
const props = defineProps<{
  vivariums: PlanVivarium[]
  categories: Data.LogCategory[]
  doseUnits: string[]
  recurrenceOptions: {
    frequencies: string[]
    maxIntervals: Record<string, number>
    monthWeeks: number[]
    weekdays: number[]
  }
  /**
   * Today for the user ("YYYY-MM-DD"), from the server.
   */
  today: string
  editing: PlanEditing | null
  /**
   * With several vivariums (global agenda), the "Tank" field.
   */
  chooseVivarium?: boolean
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  /**
   * The vivarium the product suggestions were read for, on the global
   * agenda.
   */
  suggestionsVivariumId?: string | null
  returnTo: RoutineReturn
}>()
const open = defineModel<boolean>('open', { default: false })

const page = usePage<{ inhabitantOptions?: InhabitantOption[] }>()
const { t } = useI18n()
const { categoryLabel, inputQuantity, unitLabel } = useLog()
const { weekdayName, recurrenceSummary } = useRoutine()

/**
 * ISO day of the week of a local date: 1 is Monday.
 */
function isoWeekday(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay() || 7
}

const todayDay = Number(props.today.slice(8))
const defaults = () => ({
  vivariumId: props.vivariums.length === 1 ? props.vivariums[0].id : '',
  category: '',
  volume: '',
  productName: '',
  dose: '',
  doseUnit: '',
  task: '',
  inhabitantId: '',
  movement: '',
  quantity: '',
  comment: '',
  instructions: '',
  when: 'once' as 'once' | 'regularly',
  dueOn: '',
  frequency: 'week',
  interval: 1,
  weekdays: [isoWeekday(props.today)],
  monthMode: 'day' as 'day' | 'rank',
  monthDay: todayDay,
  monthWeek: todayDay > 28 ? -1 : Math.ceil(todayDay / 7),
  monthWeekday: isoWeekday(props.today),
  startsOn: props.today,
  endsOn: '',
})
const form = reactive(defaults())

/**
 * The recurrence of the edited task when the window opened: changing it
 * while its start is past fills "From" with today.
 */
let initialRecurrence = ''
const recurrenceKey = () =>
  JSON.stringify([
    form.frequency,
    form.interval,
    form.weekdays,
    form.monthMode,
    form.monthDay,
    form.monthWeek,
    form.monthWeekday,
  ])

/**
 * Each opening starts over: empty, or from the edited task or planned
 * entry. A refused form keeps what was entered: the window stays open.
 */
watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    Object.assign(form, defaults())
    const editing = props.editing
    if (!editing) return
    const template = editing.template
    Object.assign(form, {
      vivariumId: template.vivariumId,
      category: template.category,
      volume: inputQuantity(template.volumeLiters),
      productName: template.productName ?? '',
      dose: inputQuantity(template.dose),
      doseUnit: template.doseUnit ?? '',
      task: template.task ?? '',
      inhabitantId: template.inhabitantId ?? '',
      movement: template.movement ?? '',
      quantity: template.quantity === null ? '' : String(template.quantity),
      comment: template.comment ?? '',
      instructions: template.instructions ?? '',
    })
    if (editing.kind === 'planned') {
      form.dueOn = editing.template.dueOn ?? ''
      return
    }
    const task = editing.template
    Object.assign(form, {
      when: 'regularly',
      frequency: task.frequency,
      interval: task.interval,
      startsOn: task.startsOn,
      endsOn: task.endsOn ?? '',
    })
    if (task.frequency === 'week') {
      form.weekdays = [...(task.weekdays ?? [])]
    } else if (task.frequency === 'month' && task.monthWeek !== null) {
      Object.assign(form, {
        monthMode: 'rank',
        monthWeek: task.monthWeek,
        monthWeekday: task.weekdays?.[0] ?? form.monthWeekday,
      })
    } else if (task.frequency === 'month') {
      form.monthDay = task.monthDay ?? form.monthDay
    }
    initialRecurrence = recurrenceKey()
  },
  { immediate: true }
)

watch(recurrenceKey, (key) => {
  const editing = props.editing
  if (
    editing?.kind === 'recurring' &&
    key !== initialRecurrence &&
    editing.template.startsOn < props.today &&
    form.startsOn === editing.template.startsOn
  ) {
    form.startsOn = props.today
  }
})

const vivarium = computed(() => props.vivariums.find(({ id }) => id === form.vivariumId))
const categories = computed(() =>
  props.categories.filter(({ code }) => vivarium.value?.categoryCodes.includes(code))
)
const category = computed(() => categories.value.find(({ code }) => code === form.category))
const has = (field: string) => category.value !== undefined && field in category.value.fields

/**
 * Changing the vivarium keeps the fields, and empties a category that
 * does not apply to the new one, and the inhabitant of the previous one
 * (docs/features/17-population.md).
 */
watch(
  () => form.vivariumId,
  () => {
    if (form.category && !category.value) form.category = ''
    const inhabitant = page.props.inhabitantOptions?.find(({ id }) => id === form.inhabitantId)
    if (inhabitant && inhabitant.vivariumId !== form.vivariumId) form.inhabitantId = ''
  }
)

const recurring = computed(() => form.when === 'regularly')

/**
 * The edited planned entry designates a planned inhabitant: its category
 * and its inhabitant do not change.
 */
const ofPlannedInhabitant = computed(
  () =>
    props.editing?.kind === 'planned' &&
    props.editing.template.inhabitantId !== null &&
    (props.editing.template.movement === 'arrival' ||
      props.editing.template.movement === 'birth') &&
    (page.props.inhabitantOptions?.find(({ id }) => id === props.editing!.template.inhabitantId)
      ?.planned ??
      false)
)
const title = computed(() =>
  props.editing?.kind === 'recurring'
    ? t('routine.form.edit_task')
    : props.editing?.kind === 'planned'
      ? t('routine.form.edit_planned')
      : t('routine.form.title')
)

/**
 * The days of the week sent: those checked every N weeks, the one of
 * the rank every N months.
 */
const sentWeekdays = computed(() =>
  form.frequency === 'week'
    ? [...form.weekdays].sort((a, b) => a - b)
    : form.frequency === 'month' && form.monthMode === 'rank'
      ? [form.monthWeekday]
      : []
)

const summary = computed(() =>
  recurrenceSummary({
    frequency: form.frequency,
    interval: Number(form.interval) || 1,
    weekdays: sentWeekdays.value,
    monthDay: form.monthMode === 'day' ? form.monthDay : null,
    monthWeek: form.monthMode === 'rank' ? form.monthWeek : null,
    startsOn: form.startsOn,
    endsOn: form.endsOn,
  })
)

function toggleWeekday(weekday: number, checked: boolean) {
  form.weekdays = checked
    ? [...new Set([...form.weekdays, weekday])]
    : form.weekdays.filter((day) => day !== weekday)
}

const route = computed(() => {
  if (props.editing?.kind === 'recurring') return 'recurring_tasks.update'
  if (props.editing?.kind === 'planned') return 'planned_entries.update'
  return recurring.value ? 'recurring_tasks.store' : 'planned_entries.store'
})
const params = computed(() => {
  const id = form.vivariumId
  if (props.editing?.kind === 'recurring') return { id, taskId: props.editing.template.id }
  if (props.editing?.kind === 'planned') return { id, plannedEntryId: props.editing.template.id }
  return { id }
})

/**
 * The suggestions of the log are loaded once a category that has a
 * product or a task is chosen, for the vivarium chosen on the global
 * agenda. Without network, the fields stay free ones.
 */
const productSuggestions = computed(() =>
  props.chooseVivarium && props.suggestionsVivariumId !== form.vivariumId
    ? undefined
    : props.productSuggestions
)
const productNames = computed(() => (productSuggestions.value ?? []).map(({ name }) => name))
watch(
  () => [category.value?.code, form.vivariumId, open.value],
  () => {
    if (!open.value || !category.value) return
    const missing = [
      ...(has('productName') && productSuggestions.value === undefined
        ? ['productSuggestions', 'suggestionsVivariumId']
        : []),
      ...(has('task') && props.taskSuggestions === undefined ? ['taskSuggestions'] : []),
    ]
    if (missing.length > 0) {
      router.reload({
        only: missing,
        data: props.chooseVivarium ? { vivarium: form.vivariumId } : undefined,
        preserveUrl: props.chooseVivarium,
        onNetworkError: () => false,
      })
    }
  },
  { immediate: true }
)
</script>

<template>
  <ResponsiveDialog v-model:open="open" :title="title">
    <Form
      v-if="open"
      v-slot="{ errors: formErrors, processing }"
      :route="route"
      :params="params"
      :qs="returnQs(props.returnTo)"
      :options="{ preserveScroll: true }"
      class="flex flex-col gap-4"
      @success="open = false"
    >
      <FieldGroup>
        <Field v-if="props.chooseVivarium && !props.editing">
          <FieldLabel for="plan-vivarium">{{ t('routine.form.vivarium') }}</FieldLabel>
          <NativeSelect id="plan-vivarium" v-model="form.vivariumId" class="w-full" required>
            <NativeSelectOption value="" disabled>{{
              t('routine.form.choose_vivarium')
            }}</NativeSelectOption>
            <NativeSelectOption
              v-for="option in props.vivariums"
              :key="option.id"
              :value="option.id"
            >
              {{ option.name }}
            </NativeSelectOption>
          </NativeSelect>
        </Field>

        <template v-if="vivarium">
          <Field
            v-if="props.editing?.kind !== 'recurring' && !ofPlannedInhabitant"
            :data-invalid="!!formErrors.category"
          >
            <FieldLabel for="plan-category">{{ t('log.filter.label') }}</FieldLabel>
            <NativeSelect
              id="plan-category"
              v-model="form.category"
              class="w-full"
              required
              :aria-invalid="!!formErrors.category"
            >
              <NativeSelectOption value="" disabled>{{
                t('log.form.choose_category')
              }}</NativeSelectOption>
              <NativeSelectOption
                v-for="option in categories"
                :key="option.code"
                :value="option.code"
              >
                {{ categoryLabel(option.code) }}
              </NativeSelectOption>
            </NativeSelect>
            <FieldError :errors="[formErrors.category]" />
          </Field>
          <input type="hidden" name="category" :value="form.category" />

          <template v-if="category">
            <InhabitantFields
              v-if="has('inhabitantId')"
              v-model:inhabitant-id="form.inhabitantId"
              v-model:movement="form.movement"
              v-model:quantity="form.quantity"
              :vivarium-id="form.vivariumId"
              template
              :fixed="ofPlannedInhabitant"
              :edited="props.editing !== null"
              :without-planned="recurring"
              :errors="formErrors"
            />
            <Field v-if="has('volumeLiters')" :data-invalid="!!formErrors.volumeLiters">
              <FieldLabel for="plan-volume">
                {{
                  category.fields.volumeLiters === 'required'
                    ? t('log.form.volume_changed')
                    : t('log.form.volume_added')
                }}
                <span class="font-normal text-muted-foreground">{{ t('log.form.optional') }}</span>
              </FieldLabel>
              <UnitInput
                id="plan-volume"
                v-model="form.volume"
                unit="L"
                name="volumeLiters"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                :aria-invalid="!!formErrors.volumeLiters"
              />
              <FieldError :errors="[formErrors.volumeLiters]" />
            </Field>

            <Field v-if="has('productName')" :data-invalid="!!formErrors.productName">
              <FieldLabel for="plan-product">
                {{ t('log.form.product') }}
                <span class="font-normal text-muted-foreground">{{ t('log.form.optional') }}</span>
              </FieldLabel>
              <SuggestionInput
                id="plan-product"
                v-model="form.productName"
                name="productName"
                :suggestions="productNames"
                maxlength="100"
                :aria-invalid="!!formErrors.productName"
              />
              <FieldError :errors="[formErrors.productName]" />
            </Field>

            <div v-if="has('dose')" class="grid grid-cols-2 gap-4">
              <Field :data-invalid="!!formErrors.dose">
                <FieldLabel for="plan-dose">
                  {{ t('log.form.dose') }}
                  <span class="font-normal text-muted-foreground">{{
                    t('log.form.optional')
                  }}</span>
                </FieldLabel>
                <Input
                  id="plan-dose"
                  v-model="form.dose"
                  name="dose"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  :aria-invalid="!!formErrors.dose"
                />
                <FieldError :errors="[formErrors.dose]" />
              </Field>
              <Field :data-invalid="!!formErrors.doseUnit">
                <FieldLabel for="plan-dose-unit">{{ t('log.form.dose_unit') }}</FieldLabel>
                <NativeSelect
                  id="plan-dose-unit"
                  v-model="form.doseUnit"
                  name="doseUnit"
                  class="w-full"
                  :aria-invalid="!!formErrors.doseUnit"
                >
                  <NativeSelectOption value="">{{ t('log.form.no_unit') }}</NativeSelectOption>
                  <NativeSelectOption v-for="unit in props.doseUnits" :key="unit" :value="unit">
                    {{ unitLabel(unit, 2) }}
                  </NativeSelectOption>
                </NativeSelect>
                <FieldError :errors="[formErrors.doseUnit]" />
              </Field>
            </div>

            <Field v-if="has('task')" :data-invalid="!!formErrors.task">
              <FieldLabel for="plan-task">
                {{ t('log.form.task') }}
                <span class="font-normal text-muted-foreground">{{ t('log.form.optional') }}</span>
              </FieldLabel>
              <SuggestionInput
                id="plan-task"
                v-model="form.task"
                name="task"
                :suggestions="props.taskSuggestions ?? []"
                maxlength="100"
                :aria-invalid="!!formErrors.task"
              />
              <FieldError :errors="[formErrors.task]" />
            </Field>

            <Field :data-invalid="!!formErrors.comment">
              <FieldLabel for="plan-comment">
                <template v-if="category.comment === 'required'">{{ t('log.form.note') }}</template>
                <template v-else>
                  {{ t('log.form.comment') }}
                  <span class="font-normal text-muted-foreground">{{
                    t('log.form.optional')
                  }}</span>
                </template>
              </FieldLabel>
              <Textarea
                id="plan-comment"
                v-model="form.comment"
                name="comment"
                rows="2"
                maxlength="2000"
                :required="category.comment === 'required'"
                :aria-invalid="!!formErrors.comment"
              />
              <FieldDescription>{{ t('routine.form.comment_hint') }}</FieldDescription>
              <FieldError :errors="[formErrors.comment]" />
            </Field>

            <Field :data-invalid="!!formErrors.instructions">
              <FieldLabel for="plan-instructions">
                {{ t('routine.form.instructions') }}
                <span class="font-normal text-muted-foreground">{{ t('log.form.optional') }}</span>
              </FieldLabel>
              <Textarea
                id="plan-instructions"
                v-model="form.instructions"
                name="instructions"
                rows="4"
                maxlength="2000"
                :aria-invalid="!!formErrors.instructions"
              />
              <FieldDescription>{{ t('routine.form.instructions_hint') }}</FieldDescription>
              <FieldError :errors="[formErrors.instructions]" />
            </Field>
          </template>

          <FieldSet>
            <FieldLegend variant="label">{{ t('routine.form.when') }}</FieldLegend>
            <div v-if="!props.editing" class="grid grid-cols-2 gap-2" role="radiogroup">
              <label
                v-for="choice in ['once', 'regularly'] as const"
                :key="choice"
                class="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-primary/5"
              >
                <input v-model="form.when" type="radio" :value="choice" class="accent-primary" />
                {{ t(`routine.form.${choice}`) }}
              </label>
            </div>

            <Field v-if="!recurring" :data-invalid="!!formErrors.dueOn">
              <FieldLabel for="plan-due-on">
                {{ t('routine.form.date') }}
                <span class="font-normal text-muted-foreground">{{ t('log.form.optional') }}</span>
              </FieldLabel>
              <Input
                id="plan-due-on"
                v-model="form.dueOn"
                name="dueOn"
                type="date"
                :aria-invalid="!!formErrors.dueOn"
              />
              <FieldDescription>{{ t('routine.form.date_hint') }}</FieldDescription>
              <FieldError :errors="[formErrors.dueOn]" />
            </Field>

            <template v-else>
              <div class="flex flex-wrap items-center gap-2">
                <label for="plan-interval" class="text-sm">{{ t('routine.form.every') }}</label>
                <Input
                  id="plan-interval"
                  v-model.number="form.interval"
                  name="interval"
                  type="number"
                  min="1"
                  :max="props.recurrenceOptions.maxIntervals[form.frequency]"
                  class="w-20"
                  required
                  :aria-invalid="!!formErrors.interval"
                />
                <NativeSelect
                  id="plan-frequency"
                  v-model="form.frequency"
                  name="frequency"
                  :aria-label="t('routine.form.every')"
                  :aria-invalid="!!formErrors.frequency"
                >
                  <NativeSelectOption
                    v-for="frequency in props.recurrenceOptions.frequencies"
                    :key="frequency"
                    :value="frequency"
                  >
                    {{
                      t(`routine.form.units.${frequency}`, { count: Number(form.interval) || 1 })
                    }}
                  </NativeSelectOption>
                </NativeSelect>
              </div>
              <FieldError :errors="[formErrors.interval, formErrors.frequency]" />

              <Field v-if="form.frequency === 'week'" :data-invalid="!!formErrors.weekdays">
                <FieldLabel>{{ t('routine.form.weekdays') }}</FieldLabel>
                <div class="flex flex-wrap gap-x-4 gap-y-2">
                  <label
                    v-for="weekday in props.recurrenceOptions.weekdays"
                    :key="weekday"
                    class="flex items-center gap-1.5 text-sm"
                  >
                    <Checkbox
                      :model-value="form.weekdays.includes(weekday)"
                      @update:model-value="(checked) => toggleWeekday(weekday, checked === true)"
                    />
                    {{ weekdayName(weekday) }}
                  </label>
                </div>
                <FieldError :errors="[formErrors.weekdays]" />
              </Field>

              <template v-if="form.frequency === 'month'">
                <div class="flex flex-wrap items-center gap-2" role="radiogroup">
                  <span class="text-sm">{{ t('routine.form.month_mode') }}</span>
                  <label class="flex items-center gap-1.5 text-sm">
                    <input
                      v-model="form.monthMode"
                      type="radio"
                      value="day"
                      class="accent-primary"
                    />
                    <NativeSelect
                      v-model.number="form.monthDay"
                      :aria-label="t('routine.form.month_day')"
                      :disabled="form.monthMode !== 'day'"
                    >
                      <NativeSelectOption v-for="day in 31" :key="day" :value="day">{{
                        day
                      }}</NativeSelectOption>
                    </NativeSelect>
                  </label>
                  <label class="flex items-center gap-1.5 text-sm">
                    <input
                      v-model="form.monthMode"
                      type="radio"
                      value="rank"
                      class="accent-primary"
                    />
                    <NativeSelect
                      v-model.number="form.monthWeek"
                      :aria-label="t('routine.form.month_rank')"
                      :disabled="form.monthMode !== 'rank'"
                    >
                      <NativeSelectOption
                        v-for="rank in props.recurrenceOptions.monthWeeks"
                        :key="rank"
                        :value="rank"
                        >{{ t(`routine.ranks.${rank}`) }}</NativeSelectOption
                      >
                    </NativeSelect>
                    <NativeSelect
                      v-model.number="form.monthWeekday"
                      :aria-label="t('routine.form.weekday')"
                      :disabled="form.monthMode !== 'rank'"
                    >
                      <NativeSelectOption
                        v-for="weekday in props.recurrenceOptions.weekdays"
                        :key="weekday"
                        :value="weekday"
                        >{{ weekdayName(weekday) }}</NativeSelectOption
                      >
                    </NativeSelect>
                  </label>
                </div>
                <input
                  v-if="form.monthMode === 'day'"
                  type="hidden"
                  name="monthDay"
                  :value="form.monthDay"
                />
                <input v-else type="hidden" name="monthWeek" :value="form.monthWeek" />
                <FieldError
                  :errors="[formErrors.monthDay, formErrors.monthWeek, formErrors.weekdays]"
                />
              </template>
              <input
                v-for="weekday in sentWeekdays"
                :key="weekday"
                type="hidden"
                name="weekdays[]"
                :value="weekday"
              />

              <div class="grid grid-cols-2 gap-4">
                <Field :data-invalid="!!formErrors.startsOn">
                  <FieldLabel for="plan-starts-on">{{ t('routine.form.starts_on') }}</FieldLabel>
                  <Input
                    id="plan-starts-on"
                    v-model="form.startsOn"
                    name="startsOn"
                    type="date"
                    required
                    :aria-invalid="!!formErrors.startsOn"
                  />
                  <FieldError :errors="[formErrors.startsOn]" />
                </Field>
                <Field :data-invalid="!!formErrors.endsOn">
                  <FieldLabel for="plan-ends-on">
                    {{ t('routine.form.ends_on') }}
                    <span class="font-normal text-muted-foreground">{{
                      t('log.form.optional')
                    }}</span>
                  </FieldLabel>
                  <Input
                    id="plan-ends-on"
                    v-model="form.endsOn"
                    name="endsOn"
                    type="date"
                    :aria-invalid="!!formErrors.endsOn"
                  />
                  <FieldError :errors="[formErrors.endsOn]" />
                </Field>
              </div>
              <p class="text-sm text-muted-foreground" aria-live="polite" data-summary>
                {{ summary }}
              </p>
            </template>
          </FieldSet>
        </template>
      </FieldGroup>

      <DialogFooter>
        <Button type="button" variant="secondary" @click="open = false">
          {{ t('routine.form.cancel') }}
        </Button>
        <Button type="submit" :disabled="processing || !vivarium">{{
          t('routine.form.submit')
        }}</Button>
      </DialogFooter>
    </Form>
  </ResponsiveDialog>
</template>
