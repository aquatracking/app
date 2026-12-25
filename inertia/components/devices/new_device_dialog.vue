<script setup lang="ts">
import { ref } from 'vue'
import { Plus } from '@lucide/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import DeviceNameForm from '~/components/devices/device_name_form.vue'

/**
 * "New sensor", below the list of the sensors page, for the owner
 * (docs/features/12-sensors.md).
 */
const props = defineProps<{ vivariumId: string }>()

const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <ResponsiveDialog v-model:open="open" :title="t('devices.new')">
    <template #trigger>
      <Button variant="secondary" class="self-start"><Plus />{{ t('devices.new') }}</Button>
    </template>
    <DeviceNameForm
      :vivarium-id="props.vivariumId"
      @success="open = false"
      @cancel="open = false"
    />
  </ResponsiveDialog>
</template>
