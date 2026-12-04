<script setup lang="ts">
import { ref, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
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
 * guide filled with it. It comes from the flash `deviceToken`, which the
 * client strips from the history: going back never shows it again. The
 * server keeps only its hash.
 */
const props = defineProps<{ guide: { url: string; parameters: GuideParameter[] } }>()

const { t } = useI18n()
const page = usePage()
const open = ref(false)
const shown = ref(page.flash.deviceToken)

watch(
  () => page.flash.deviceToken,
  (deviceToken) => {
    if (!deviceToken) return
    shown.value = deviceToken
    open.value = true
  },
  { immediate: true }
)
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent v-if="shown" class="flex max-h-[90dvh] flex-col sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle class="wrap-anywhere">{{
          t('devices.token.title', { name: shown.deviceName })
        }}</DialogTitle>
        <DialogDescription>{{ t('devices.token.description') }}</DialogDescription>
      </DialogHeader>
      <div class="flex min-h-0 flex-col gap-4 overflow-y-auto">
        <CopyField :value="shown.token" :label="t('devices.token.label')" />
        <HomeAssistantGuide
          :url="props.guide.url"
          :parameters="props.guide.parameters"
          :name="shown.deviceName"
          :token="shown.token"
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
