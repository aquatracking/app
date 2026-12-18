<script setup lang="ts">
import { computed, onMounted, reactive, watch } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { Textarea } from '~/components/ui/textarea'
import SuggestionInput from '~/components/suggestion_input.vue'
import CompletesField from '~/components/log_entries/completes_field.vue'
import InhabitantFields from '~/components/inhabitants/inhabitant_fields.vue'
import type { InhabitantOption } from '~/composables/use_population'
import type { Completion } from '#helpers/completion'
import { useI18n } from '~/composables/use_i18n'
import { type LogEntryDraft, parseVolume, useLog } from '~/composables/use_log'
import { useMeasures } from '~/composables/use_measures'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '~/components/ui/field'

/**
 * The form of an entry of the log (docs/features/13-log.md), new or
 * edited, for one category: a date and time in the time zone of the
 * user, the fields of the category and the comment. Only these fields
 * are sent: the server refuses those of another category. Everything is
 * checked again by the server. Its title and the choice of the category
 * are those of the window that holds it.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium, 'id' | 'volumeLiters'>
  category: Data.LogCategory
  doseUnits: string[]
  entry?: Data.LogEntry
  /**
   * Created from the log page: the server then goes back to it.
   */
  fromLog?: boolean
  /**
   * Filter and page of the log to go back to.
   */
  qs?: Record<string, string | number>
  productSuggestions?: Data.LogProductSuggestion[]
  taskSuggestions?: string[]
  /**
   * What is entered, when the window keeps it across a change of
   * category ("Edit"). Without it, the form starts from the entry, or
   * empty.
   */
  draft?: LogEntryDraft
  /**
   * The recurring task or the planned entry the new entry completes, set
   * by "Done" (docs/features/15-routine.md).
   */
  completes?: Completion
  /**
   * Query of the partial reload of the suggestions, on a page of several
   * vivariums (global agenda): the vivarium they are read for, sent back
   * as "suggestionsVivariumId".
   */
  suggestionsQuery?: Record<string, string>
  /**
   * The inhabitant of a new entry, chosen and not modifiable: "New entry"
   * of the page of an inhabitant (docs/features/17-population.md).
   */
  inhabitant?: string
  /**
   * The inhabitant of the draft is not modifiable: "Done" on a template
   * that has one.
   */
  inhabitantFixed?: boolean
}>()

/**
 * Shared with the window: the date and time entered are kept when the
 * choice changes.
 */
const occurredAt = defineModel<string>('occurredAt')

const emit = defineEmits<{ success: []; cancel: [] }>()

const { t } = useI18n()
const { localNow } = useMeasures()
const {
  categoryLabel,
  formatQuantity,
  entryDraft,
  inputQuantity,
  percentLabel,
  unitLabel,
  waterChangePercent,
} = useLog()

if (occurredAt.value === undefined) {
  occurredAt.value = props.entry?.localOccurredAt ?? localNow()
}

const has = (field: string) => field in props.category.fields

const fields = props.draft ?? reactive(entryDraft(props.entry))
if (props.inhabitant) fields.inhabitantId = props.inhabitant

/**
 * The inhabitant of an entry does not change once saved
 * (docs/features/17-population.md).
 */
const inhabitantFixed = computed(
  () => props.entry !== undefined || props.inhabitant !== undefined || props.inhabitantFixed
)

/**
 * Without any inhabitant on the vivarium, the form of an "inhabitants"
 * entry only invites to create one.
 */
const page = usePage<{ inhabitantOptions?: InhabitantOption[] }>()
const noInhabitant = computed(
  () =>
    has('inhabitantId') &&
    !(page.props.inhabitantOptions ?? []).some(({ vivariumId }) => vivariumId === props.vivarium.id)
)

/**
 * Share of the vivarium the volume being entered renews, shown under
 * the field of a water change: null for another category, a vivarium
 * without volume or a volume the server would refuse.
 */
const volumeShare = computed(() => {
  const liters = parseVolume(fields.volume)
  if (props.category.code !== 'water_change' || liters === null) {
    return null
  }
  const percent = waterChangePercent(liters, props.vivarium.volumeLiters)
  return percent === null ? null : percentLabel(percent)
})

/**
 * Fields of the entry the new category does not have: they are cleared
 * when it is saved. The volume is kept between a water change and a
 * top-off.
 */
const clearsFields = computed(() => {
  const entry = props.entry
  return (
    entry !== undefined &&
    entry.category !== props.category.code &&
    (['volumeLiters', 'productName', 'dose', 'task'] as const).some(
      (field) => entry[field] !== null && !has(field)
    )
  )
})

const productNames = computed(() => (props.productSuggestions ?? []).map(({ name }) => name))

/**
 * Choosing a suggested product pre-fills its dose and unit. They go
 * together: once the user filled or changed one of them, both are left
 * as they are. While each is empty or still holds what was pre-filled,
 * they follow the product: they take the dose and unit of the new one,
 * or are emptied when the name has none.
 */
function prefillDose() {
  const { prefilled } = fields
  const untouched =
    (fields.dose.trim() === '' || fields.dose === prefilled.dose) &&
    (fields.doseUnit === '' || fields.doseUnit === prefilled.doseUnit)
  if (!untouched) return
  const entered = fields.productName.trim().toLocaleLowerCase()
  const suggestion = props.productSuggestions?.find(
    ({ name }) => name.toLocaleLowerCase() === entered
  )
  prefilled.dose = inputQuantity(suggestion?.dose ?? null)
  prefilled.doseUnit = suggestion?.doseUnit ?? ''
  fields.dose = prefilled.dose
  fields.doseUnit = prefilled.doseUnit
}
watch(() => fields.productName, prefillDose)

/**
 * The suggestions are not sent with the page: each is loaded once its
 * category is chosen. Without network, the field stays a free one,
 * without the "no connection" notification. A refused form reloads the
 * page without them: they are loaded again.
 */
function loadSuggestions() {
  const missing = [
    ...(has('productName') && props.productSuggestions === undefined ? ['productSuggestions'] : []),
    ...(has('task') && props.taskSuggestions === undefined ? ['taskSuggestions'] : []),
  ]
  if (missing.length > 0) {
    router.reload({
      only: props.suggestionsQuery ? [...missing, 'suggestionsVivariumId'] : missing,
      data: props.suggestionsQuery,
      preserveUrl: props.suggestionsQuery !== undefined,
      onNetworkError: () => false,
    })
  }
}
onMounted(loadSuggestions)
watch(
  () => [props.productSuggestions, props.taskSuggestions],
  () => {
    if (Object.keys(usePage().props.errors ?? {}).length > 0) loadSuggestions()
  }
)
</script>

<template>
  <Form
    v-slot="{ errors, processing }"
    :route="props.entry ? 'log_entries.update' : 'log_entries.store'"
    :params="
      props.entry ? { id: props.vivarium.id, entryId: props.entry.id } : { id: props.vivarium.id }
    "
    :qs="props.qs"
    :options="{ preserveScroll: true }"
    class="flex min-h-0 flex-1 flex-col gap-4"
    @success="emit('success')"
  >
    <input type="hidden" name="category" :value="props.category.code" />
    <input v-if="props.fromLog" type="hidden" name="from" value="log" />
    <p v-if="errors.category" class="px-1 text-sm text-destructive" role="alert">
      {{ errors.category }}
    </p>

    <FieldGroup class="min-h-0 flex-1 overflow-y-auto px-1">
      <!-- Shown above the fields, in the scrolling area: the instructions of "Done". -->
      <slot name="before" />
      <InhabitantFields
        v-if="has('inhabitantId')"
        v-model:inhabitant-id="fields.inhabitantId"
        v-model:movement="fields.movement"
        v-model:quantity="fields.quantity"
        :vivarium-id="props.vivarium.id"
        :fixed="inhabitantFixed"
        :edited="props.entry !== undefined"
        :without-planned="props.entry !== undefined"
        :errors="errors"
      />
      <Field v-if="!noInhabitant" :data-invalid="!!errors.occurredAt">
        <FieldLabel for="log-occurred-at">{{ t('log.form.occurred_at') }}</FieldLabel>
        <Input
          id="log-occurred-at"
          v-model="occurredAt"
          name="occurredAt"
          type="datetime-local"
          required
          :aria-invalid="!!errors.occurredAt"
        />
        <FieldError :errors="[errors.occurredAt]" />
      </Field>

      <Field v-if="has('volumeLiters')" :data-invalid="!!errors.volumeLiters">
        <FieldLabel for="log-volume">
          {{
            props.category.fields.volumeLiters === 'required'
              ? t('log.form.volume_changed')
              : t('log.form.volume_added')
          }}
          <span
            v-if="props.category.fields.volumeLiters === 'optional'"
            class="font-normal text-muted-foreground"
            >{{ t('log.form.optional') }}</span
          >
        </FieldLabel>
        <Input
          id="log-volume"
          v-model="fields.volume"
          name="volumeLiters"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          :required="props.category.fields.volumeLiters === 'required'"
          :aria-invalid="!!errors.volumeLiters"
        />
        <FieldDescription v-if="props.category.fields.volumeLiters === 'optional'">{{
          t('log.form.volume_added_hint')
        }}</FieldDescription>
        <FieldDescription v-if="volumeShare" data-volume-share>{{
          t('log.form.volume_share', {
            percent: volumeShare,
            volume: formatQuantity(props.vivarium.volumeLiters!),
          })
        }}</FieldDescription>
        <FieldError :errors="[errors.volumeLiters]" />
      </Field>

      <Field v-if="has('productName')" :data-invalid="!!errors.productName">
        <FieldLabel for="log-product">{{ t('log.form.product') }}</FieldLabel>
        <SuggestionInput
          id="log-product"
          v-model="fields.productName"
          name="productName"
          :suggestions="productNames"
          maxlength="100"
          required
          :aria-invalid="!!errors.productName"
        />
        <FieldError :errors="[errors.productName]" />
      </Field>

      <div v-if="has('dose')" class="grid grid-cols-2 gap-4">
        <Field :data-invalid="!!errors.dose">
          <FieldLabel for="log-dose">
            {{ t('log.form.dose') }}
            <span class="font-normal text-muted-foreground">{{ t('log.form.optional') }}</span>
          </FieldLabel>
          <Input
            id="log-dose"
            v-model="fields.dose"
            name="dose"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            :aria-invalid="!!errors.dose"
          />
          <FieldError :errors="[errors.dose]" />
        </Field>
        <Field :data-invalid="!!errors.doseUnit">
          <FieldLabel for="log-dose-unit">{{ t('log.form.dose_unit') }}</FieldLabel>
          <NativeSelect
            id="log-dose-unit"
            v-model="fields.doseUnit"
            name="doseUnit"
            class="w-full"
            :aria-invalid="!!errors.doseUnit"
          >
            <NativeSelectOption value="">{{ t('log.form.no_unit') }}</NativeSelectOption>
            <NativeSelectOption v-for="unit in props.doseUnits" :key="unit" :value="unit">
              {{ unitLabel(unit, 2) }}
            </NativeSelectOption>
          </NativeSelect>
          <FieldError :errors="[errors.doseUnit]" />
        </Field>
      </div>

      <Field v-if="has('task')" :data-invalid="!!errors.task">
        <FieldLabel for="log-task">{{ t('log.form.task') }}</FieldLabel>
        <SuggestionInput
          id="log-task"
          v-model="fields.task"
          name="task"
          :suggestions="props.taskSuggestions ?? []"
          maxlength="100"
          required
          :aria-invalid="!!errors.task"
        />
        <FieldDescription>{{ t('log.form.task_hint') }}</FieldDescription>
        <FieldError :errors="[errors.task]" />
      </Field>

      <Field v-if="!noInhabitant" :data-invalid="!!errors.comment">
        <FieldLabel for="log-comment">
          <template v-if="props.category.comment === 'required'">{{ t('log.form.note') }}</template>
          <template v-else>
            {{ t('log.form.comment') }}
            <span class="font-normal text-muted-foreground">{{ t('log.form.optional') }}</span>
          </template>
        </FieldLabel>
        <Textarea
          id="log-comment"
          v-model="fields.comment"
          name="comment"
          rows="3"
          maxlength="2000"
          :required="props.category.comment === 'required'"
          :aria-invalid="!!errors.comment"
        />
        <FieldError :errors="[errors.comment]" />
      </Field>

      <CompletesField
        v-if="!noInhabitant"
        :vivarium-id="props.vivarium.id"
        :category="props.category.code"
        :entry="props.entry"
        :fixed="props.completes"
        :product-name="fields.productName"
        :task="fields.task"
        :inhabitant-id="fields.inhabitantId"
        :movement="fields.movement"
        :errors="errors"
      />

      <p v-if="props.entry && clearsFields" class="text-sm text-muted-foreground">
        {{ t('log.form.category_change', { category: categoryLabel(props.entry.category) }) }}
      </p>
    </FieldGroup>

    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button type="button" variant="outline" @click="emit('cancel')">
        {{ t('log.form.cancel') }}
      </Button>
      <Button v-if="!noInhabitant" type="submit" :disabled="processing">{{
        t('log.form.submit')
      }}</Button>
    </div>
  </Form>
</template>
