<script setup lang="ts">
import { useId } from 'vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useLog } from '~/composables/use_log'
import { Field, FieldError, FieldLabel } from '~/components/ui/field'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'

/**
 * The category of an entry of the log or of a plan
 * (docs/features/13-log.md): it decides the fields that follow it.
 */
const props = defineProps<{ categories: Data.LogCategory[]; error?: string }>()
const category = defineModel<string>({ required: true })

const { t } = useI18n()
const { categoryLabel } = useLog()
const id = useId()
</script>

<template>
  <Field :data-invalid="!!props.error">
    <FieldLabel :for="id">{{ t('log.filter.label') }}</FieldLabel>
    <NativeSelect
      :id="id"
      v-model="category"
      class="w-full"
      required
      :aria-invalid="!!props.error"
      data-category
    >
      <NativeSelectOption value="" disabled>{{ t('log.form.choose_category') }}</NativeSelectOption>
      <NativeSelectOption v-for="{ code } in props.categories" :key="code" :value="code">
        {{ categoryLabel(code) }}
      </NativeSelectOption>
    </NativeSelect>
    <FieldError :errors="[props.error]" />
  </Field>
</template>
