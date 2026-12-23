<script setup lang="ts">
import { ref, watch } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { Form } from '@adonisjs/inertia/vue'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { DialogFooter } from '~/components/ui/dialog'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import { Field, FieldError, FieldLabel } from '~/components/ui/field'
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '~/components/ui/alert-dialog'

/**
 * Deletion of the measures of a sensor over a period, optionally of one
 * parameter (docs/features/12-sensors.md#supprimer-une-période): local
 * start and end, end included. Before sending, the number of measures
 * that will be deleted, counted by the server ("periodCount" of the
 * page, reloaded alone); only the answer to the last change counts, the
 * reloads running in parallel. "Delete" waits for a count above zero,
 * then a confirmation recalls it.
 */
const props = defineProps<{
  vivariumId: string
  device: { id: string; name: string }
  types: { code: string }[]
  /**
   * Period and parameter the window opens on, as the unfolded day of a
   * sensor gives them (docs/features/20-activity.md).
   */
  initial?: { from: string; to: string; type: string }
  /**
   * What the server needs to go back to the activity page.
   */
  qs?: Record<string, string>
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { typeLabel, localNow } = useMeasures()
const page = usePage<{ periodCount?: { deviceId: string; count: number } | null }>()

const from = ref(props.initial?.from ?? localNow())
const to = ref(props.initial?.to ?? localNow())
const type = ref(props.initial?.type ?? '')
const count = ref<number | null>(null)
const confirming = ref(false)
const form = ref<HTMLElement | null>(null)
let lastRequest = 0

/**
 * Counts again on each change of the period, without changing the URL.
 */
watch(
  [open, from, to, type],
  () => {
    count.value = null
    const request = ++lastRequest
    if (!open.value || !from.value || !to.value) return
    router.reload({
      only: ['periodCount'],
      data: {
        periodDevice: props.device.id,
        periodFrom: from.value,
        periodTo: to.value,
        ...(type.value ? { periodType: type.value } : {}),
      },
      preserveUrl: true,
      onSuccess: () => {
        if (request !== lastRequest) return
        const result = page.props.periodCount
        count.value = result && result.deviceId === props.device.id ? result.count : null
      },
    })
  },
  { immediate: true }
)

function submit() {
  confirming.value = false
  form.value?.querySelector('form')?.requestSubmit()
}
</script>

<template>
  <ResponsiveDialog
    v-model:open="open"
    :title="t('devices.period.title', { name: props.device.name })"
    :description="t('devices.period.description')"
  >
    <div ref="form" class="contents">
      <Form
        v-slot="{ errors, processing }"
        route="device_measures.destroy_period"
        :params="{ id: props.vivariumId, deviceId: props.device.id }"
        :qs="props.qs"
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
        <DialogFooter>
          <Button type="button" variant="secondary" @click="open = false">{{
            t('devices.cancel')
          }}</Button>
          <Button
            type="button"
            variant="destructive"
            :disabled="processing || !count"
            @click="confirming = true"
            >{{ t('devices.period.submit') }}</Button
          >
        </DialogFooter>
      </Form>
    </div>
  </ResponsiveDialog>
  <AlertDialog v-model:open="confirming">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle class="wrap-anywhere">{{
          t('devices.period.confirm_title', { count: count ?? 0, name: props.device.name })
        }}</AlertDialogTitle>
        <AlertDialogDescription>{{
          t('devices.period.confirm_description')
        }}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel type="button">{{ t('devices.cancel') }}</AlertDialogCancel>
        <Button type="button" variant="destructive" @click="submit">{{
          t('devices.period.submit')
        }}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
