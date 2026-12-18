<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { type InhabitantOption, MOVEMENTS, usePopulation } from '~/composables/use_population'
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from '~/components/ui/native-select'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '~/components/ui/field'

/**
 * The fields of the category "inhabitants" (docs/features/17-population.md),
 * in the form of a log entry and in the template of the routine: the
 * inhabitant, among those of the vivarium the page received
 * ("inhabitantOptions"), current ones, then a group of the planned ones
 * (docs/features/18-planned-inhabitants.md), then a group of the former
 * ones; the movement, a group of choices without default, without
 * "Birth" for the flora, only "Arrival" and "Birth" for a planned
 * inhabitant; the number, with its help, required for a planned
 * inhabitant. "withoutPlanned": the planned inhabitants are not offered
 * (an edited entry, a recurring task), and a planned one chosen is
 * emptied.
 *
 * "fixed": the inhabitant is shown and not modifiable (an edited entry,
 * "New entry" of the page of an inhabitant, "Done" on a template that
 * has one). "template": the fields of a template, all optional, the
 * number never pre-filled, shown even on a vivarium without inhabitant.
 * For an entry, the number is pre-filled with 1 for a death or a removal
 * of a counted inhabitant, as long as the user has not changed it: from
 * the opening for a new entry ("Done" on such a template), never for an
 * "edited" one until its movement or inhabitant changes.
 */
const props = defineProps<{
  vivariumId: string
  fixed?: boolean
  template?: boolean
  edited?: boolean
  withoutPlanned?: boolean
  errors: Record<string, string | undefined>
}>()

const inhabitantId = defineModel<string>('inhabitantId', { required: true })
const movement = defineModel<string>('movement', { required: true })
const quantity = defineModel<string>('quantity', { required: true })

const { t } = useI18n()
const { countLabel, movementLabel } = usePopulation()
const page = usePage<{ inhabitantOptions?: InhabitantOption[] }>()

const options = computed(() =>
  (page.props.inhabitantOptions ?? []).filter((option) => option.vivariumId === props.vivariumId)
)
const current = computed(() => options.value.filter((option) => !option.former && !option.planned))
const planned = computed(() =>
  props.withoutPlanned ? [] : options.value.filter((option) => option.planned)
)
const former = computed(() => options.value.filter((option) => option.former))
const chosen = computed(() => options.value.find(({ id }) => id === inhabitantId.value))

// The movement an edited planned entry opened with, kept for the planned
// inhabitant it designates (a census left on an inhabitant that became
// planned again): the server only checks it when the inhabitant changes.
const opened = props.edited ? { id: inhabitantId.value, movement: movement.value } : null

const movements = computed(() =>
  MOVEMENTS.filter(
    (code) =>
      (code !== 'birth' || chosen.value?.kind !== 'flora') &&
      (!chosen.value?.planned ||
        code === 'arrival' ||
        code === 'birth' ||
        (opened !== null && chosen.value.id === opened.id && code === opened.movement))
  )
)
watch(
  [chosen, movements, () => props.withoutPlanned],
  ([inhabitant]) => {
    if (movement.value !== '' && !movements.value.includes(movement.value as never)) {
      movement.value = ''
    }
    if (inhabitant?.planned && props.withoutPlanned) inhabitantId.value = ''
  },
  { immediate: true }
)

/**
 * What the number was pre-filled with: changed by the user, it is left
 * as it is.
 */
const prefilled = ref('')
// Primitives only: a reload of the options (validation error, live update)
// gives new objects and must not pre-fill again a number the user emptied.
watch(
  [movement, () => chosen.value?.id, () => chosen.value?.counted],
  () => {
    if (props.template || (quantity.value !== '' && quantity.value !== prefilled.value)) return
    prefilled.value =
      chosen.value?.counted && (movement.value === 'death' || movement.value === 'removal')
        ? '1'
        : ''
    quantity.value = prefilled.value
  },
  { immediate: !props.edited }
)

const hint = computed(() => {
  if (movement.value === 'removal') return t('population.entry_form.removal_hint')
  if (movement.value === 'census' && chosen.value) {
    return t('population.currently', { count: countLabel(chosen.value) })
  }
  if (
    (movement.value === 'birth' || movement.value === 'death') &&
    chosen.value &&
    !chosen.value.counted &&
    !chosen.value.planned
  ) {
    return t('population.entry_form.optional_hint')
  }
  return null
})

const quantityRequired = computed(
  () =>
    !props.template &&
    (chosen.value?.planned === true ||
      movement.value === 'arrival' ||
      movement.value === 'census' ||
      (chosen.value?.counted === true &&
        (movement.value === 'birth' || movement.value === 'death')))
)

const optionLabel = (option: InhabitantOption) =>
  option.planned
    ? t('population.entry_form.planned_option', { name: option.displayName })
    : t('population.entry_form.option', { name: option.displayName, count: countLabel(option) })
</script>

<template>
  <div
    v-if="options.length === 0 && !props.template"
    class="flex flex-col items-start gap-2"
    data-no-inhabitant
  >
    <p class="text-sm text-muted-foreground">{{ t('population.entry_form.no_inhabitant') }}</p>
    <Button variant="outline" size="sm" as-child>
      <Link route="inhabitants.index" :params="{ id: props.vivariumId }">{{
        t('population.new')
      }}</Link>
    </Button>
  </div>
  <template v-else>
    <Field :data-invalid="!!props.errors.inhabitantId">
      <FieldLabel for="log-inhabitant">
        {{ t('population.entry_form.inhabitant') }}
        <span v-if="props.template" class="font-normal text-muted-foreground">{{
          t('population.form.optional')
        }}</span>
      </FieldLabel>
      <NativeSelect
        id="log-inhabitant"
        v-model="inhabitantId"
        :name="props.fixed ? undefined : 'inhabitantId'"
        class="w-full"
        :disabled="props.fixed"
        :required="!props.template"
        :aria-invalid="!!props.errors.inhabitantId"
      >
        <NativeSelectOption value="" :disabled="!props.template">{{
          props.template
            ? t('population.entry_form.none')
            : t('population.entry_form.choose_inhabitant')
        }}</NativeSelectOption>
        <NativeSelectOption v-for="option in current" :key="option.id" :value="option.id">{{
          optionLabel(option)
        }}</NativeSelectOption>
        <NativeSelectOptGroup
          v-if="planned.length > 0"
          :label="t('population.entry_form.planned_group')"
        >
          <NativeSelectOption v-for="option in planned" :key="option.id" :value="option.id">{{
            optionLabel(option)
          }}</NativeSelectOption>
        </NativeSelectOptGroup>
        <NativeSelectOptGroup v-if="former.length > 0" :label="t('population.former_group')">
          <NativeSelectOption v-for="option in former" :key="option.id" :value="option.id">{{
            optionLabel(option)
          }}</NativeSelectOption>
        </NativeSelectOptGroup>
      </NativeSelect>
      <input v-if="props.fixed" type="hidden" name="inhabitantId" :value="inhabitantId" />
      <FieldError :errors="[props.errors.inhabitantId]" />
    </Field>

    <FieldSet :data-invalid="!!props.errors.movement">
      <FieldLegend variant="label">
        {{ t('population.entry_form.movement') }}
        <span v-if="props.template && !chosen?.planned" class="font-normal text-muted-foreground">{{
          t('population.form.optional')
        }}</span>
      </FieldLegend>
      <div class="flex flex-wrap gap-2">
        <Button
          v-for="code in movements"
          :key="code"
          type="button"
          size="sm"
          :variant="movement === code ? 'default' : 'outline'"
          :aria-pressed="movement === code"
          :data-movement="code"
          @click="movement = props.template && !chosen?.planned && movement === code ? '' : code"
          >{{ movementLabel(code) }}</Button
        >
      </div>
      <input v-if="movement !== ''" type="hidden" name="movement" :value="movement" />
      <FieldError :errors="[props.errors.movement]" />
    </FieldSet>

    <Field :data-invalid="!!props.errors.quantity">
      <FieldLabel for="log-quantity">
        {{ t('population.entry_form.quantity') }}
        <span v-if="!quantityRequired" class="font-normal text-muted-foreground">{{
          t('population.form.optional')
        }}</span>
      </FieldLabel>
      <Input
        id="log-quantity"
        v-model="quantity"
        name="quantity"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        :required="quantityRequired"
        :aria-invalid="!!props.errors.quantity"
      />
      <FieldDescription v-if="hint" data-quantity-hint>{{ hint }}</FieldDescription>
      <FieldError :errors="[props.errors.quantity]" />
    </Field>
  </template>
</template>
