<script setup lang="ts">
import { ref, watch } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import { Field, FieldError, FieldLabel } from '~/components/ui/field'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'

/**
 * Deletion of the measures of a sensor over a period, optionally of one
 * parameter (docs/features/12-sensors.md#supprimer-une-période): local
 * start and end, end included. Before sending, the number of measures
 * that will be deleted, counted by the server ("periodCount" of the
 * page, reloaded alone).
 */
const props = defineProps<{
  vivariumId: string
  device: { id: string; name: string }
  types: { code: string }[]
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { typeLabel, localNow } = useMeasures()
const page = usePage<{ periodCount?: { deviceId: string; count: number } | null }>()

const from = ref(localNow())
const to = ref(localNow())
const type = ref('')
const count = ref<number | null>(null)

/**
 * Counts again on each change of the period, without changing the URL.
 */
watch(
  [open, from, to, type],
  () => {
    count.value = null
    if (!open.value || !from.value || !to.value) return
    router.reload({
      only: ['periodCount'],
      data: {
        deviceId: props.device.id,
        from: from.value,
        to: to.value,
        ...(type.value ? { type: type.value } : {}),
      },
      preserveUrl: true,
      onSuccess: () => {
        const result = page.props.periodCount
        count.value = result && result.deviceId === props.device.id ? result.count : null
      },
    })
  },
  { immediate: true }
)
</script>

<template>
  <ResponsiveDialog
    v-model:open="open"
    :title="t('devices.period.title', { name: props.device.name })"
    :description="t('devices.period.description')"
  >
    <Form
      v-slot="{ errors, processing }"
      route="device_measures.destroy_period"
      :params="{ id: props.vivariumId, deviceId: props.device.id }"
      :options="{ preserveScroll: true }"
      class="flex flex-col gap-4"
      @success="open = false"
    >
      <div class="grid gap-4 sm:grid-cols-2">
        <Field :data-invalid="!!errors.from">
          <FieldLabel :for="`period-from-${props.device.id}`">{{
            t('devices.period.from')
          }}</FieldLabel>
          <Input
            :id="`period-from-${props.device.id}`"
            v-model="from"
            name="from"
            type="datetime-local"
            required
            :aria-invalid="!!errors.from"
          />
          <FieldError :errors="[errors.from]" />
        </Field>
        <Field :data-invalid="!!errors.to">
          <FieldLabel :for="`period-to-${props.device.id}`">{{
            t('devices.period.to')
          }}</FieldLabel>
          <Input
            :id="`period-to-${props.device.id}`"
            v-model="to"
            name="to"
            type="datetime-local"
            required
            :aria-invalid="!!errors.to"
          />
          <FieldError :errors="[errors.to]" />
        </Field>
      </div>
      <Field v-if="props.types.length > 0">
        <FieldLabel :for="`period-type-${props.device.id}`">{{
          t('devices.period.type')
        }}</FieldLabel>
        <NativeSelect :id="`period-type-${props.device.id}`" v-model="type" name="type">
          <NativeSelectOption value="">{{ t('devices.period.all_types') }}</NativeSelectOption>
          <NativeSelectOption
            v-for="measureType in props.types"
            :key="measureType.code"
            :value="measureType.code"
          >
            {{ typeLabel(measureType) }}
          </NativeSelectOption>
        </NativeSelect>
      </Field>
      <p class="min-h-5 text-sm" role="status" aria-live="polite">
        <template v-if="count !== null">{{ t('devices.period.count', { count }) }}</template>
      </p>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" @click="open = false">{{
          t('devices.cancel')
        }}</Button>
        <Button type="submit" variant="destructive" :disabled="processing || count === 0">{{
          t('devices.period.submit')
        }}</Button>
      </div>
    </Form>
  </ResponsiveDialog>
</template>
