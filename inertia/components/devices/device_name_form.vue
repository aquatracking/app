<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { DialogFooter } from '~/components/ui/dialog'
import { useI18n } from '~/composables/use_i18n'
import { Field, FieldDescription, FieldError, FieldLabel } from '~/components/ui/field'

/**
 * The name of a sensor, new or renamed (docs/features/12-sensors.md).
 * Its title is that of the window that holds it.
 */
const props = defineProps<{ vivariumId: string; device?: { id: string; name: string } }>()
const emit = defineEmits<{ success: []; cancel: [] }>()

const { t } = useI18n()
</script>

<template>
  <Form
    v-slot="{ errors, processing }"
    :route="props.device ? 'devices.update' : 'devices.store'"
    :params="
      props.device ? { id: props.vivariumId, deviceId: props.device.id } : { id: props.vivariumId }
    "
    :options="{ preserveScroll: true }"
    class="flex flex-col gap-4"
    @success="emit('success')"
  >
    <Field :data-invalid="!!errors.name">
      <FieldLabel for="device-name">{{ t('devices.name') }}</FieldLabel>
      <Input
        id="device-name"
        name="name"
        :default-value="props.device?.name"
        maxlength="100"
        autocomplete="off"
        required
        :aria-invalid="!!errors.name"
      />
      <FieldDescription>{{ t('devices.name_hint') }}</FieldDescription>
      <FieldError :errors="[errors.name]" />
    </Field>
    <DialogFooter>
      <Button type="button" variant="secondary" @click="emit('cancel')">{{
        t('devices.cancel')
      }}</Button>
      <Button type="submit" :disabled="processing">{{
        props.device ? t('devices.save') : t('devices.create')
      }}</Button>
    </DialogFooter>
  </Form>
</template>
