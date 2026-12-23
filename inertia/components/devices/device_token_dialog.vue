<script setup lang="ts">
import { ref, watch } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import CopyField from '~/components/devices/copy_field.vue'
import type { GuideParameter } from '~/components/devices/home_assistant_yaml'
import HomeAssistantGuide from '~/components/devices/home_assistant_guide.vue'
import { DialogFooter } from '~/components/ui/dialog'
import ResponsiveDialog from '~/components/responsive_dialog.vue'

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
  <ResponsiveDialog
    v-if="shown"
    v-model:open="open"
    :title="t('devices.token.title', { name: shown.deviceName })"
    :description="t('devices.token.description')"
  >
    <div class="flex flex-col gap-4">
      <CopyField :value="shown.token" :label="t('devices.token.label')" />
      <HomeAssistantGuide
        :url="props.guide.url"
        :parameters="props.guide.parameters"
        :name="shown.deviceName"
        :token="shown.token"
      />
      <DialogFooter>
        <Button type="button" variant="secondary" @click="open = false">
          {{ t('devices.close') }}
        </Button>
      </DialogFooter>
    </div>
  </ResponsiveDialog>
</template>
