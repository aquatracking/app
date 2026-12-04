<script setup lang="ts">
import { ref, watch } from 'vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import CopyField from '~/components/devices/copy_field.vue'
import type { GuideParameter } from '~/components/devices/home_assistant_yaml'
import HomeAssistantGuide from '~/components/devices/home_assistant_guide.vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog'

/**
 * The token of a sensor, shown once after its creation, its re-enabling
 * or a new token (docs/features/12-sensors.md), with the Home Assistant
 * guide filled with it. It comes from a one-time flash: the server keeps
 * only its hash.
 */
const props = defineProps<{
  shown: { deviceId: string; deviceName: string; token: string } | null
  guide: { url: string; parameters: GuideParameter[] }
}>()

const { t } = useI18n()
const open = ref(false)

watch(
  () => props.shown?.token,
  (token) => {
    if (token) open.value = true
  },
  { immediate: true }
)
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent v-if="props.shown" class="flex max-h-[90dvh] flex-col sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle class="wrap-anywhere">{{
          t('devices.token.title', { name: props.shown.deviceName })
        }}</DialogTitle>
        <DialogDescription>{{ t('devices.token.description') }}</DialogDescription>
      </DialogHeader>
      <div class="flex min-h-0 flex-col gap-4 overflow-y-auto">
        <CopyField :value="props.shown.token" :label="t('devices.token.label')" />
        <HomeAssistantGuide
          :url="props.guide.url"
          :parameters="props.guide.parameters"
          :name="props.shown.deviceName"
          :token="props.shown.token"
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" @click="open = false">
          {{ t('devices.close') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
