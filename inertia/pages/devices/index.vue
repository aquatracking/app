<script setup lang="ts">
import { ChevronRight, Radio } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Card } from '~/components/ui/card'
import { Badge } from '~/components/ui/badge'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { useMeasures } from '~/composables/use_measures'
import { Separator } from '~/components/ui/separator'
import SettingsHeader from '~/components/vivariums/settings_header.vue'
import SettingsSection from '~/components/settings_section.vue'
import DeviceActions from '~/components/devices/device_actions.vue'
import NewDeviceDialog from '~/components/devices/new_device_dialog.vue'
import DeviceTokenDialog from '~/components/devices/device_token_dialog.vue'
import HomeAssistantGuide from '~/components/devices/home_assistant_guide.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '~/components/ui/empty'

defineOptions({ layout: AppLayout })

/**
 * Sensors of a vivarium (docs/features/12-sensors.md): active then
 * disabled, by name, each with its last send and the reasons of its
 * refusals, in the language of the viewer. The owner creates and manages
 * them, gets the Home Assistant guide, folded, and, once, the token of a sensor
 * (flash); the owner and the members delete measures of a sensor over a period.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  devices: Data.Device[]
  isOwner: boolean
  deviceTypes: { code: string }[]
  guide: { url: string; parameters: { code: string; unit: string }[] } | null
  /**
   * Number of measures of a sensor over a period, loaded alone by the
   * period window.
   */
  periodCount?: { deviceId: string; count: number } | null
}>()

const { t } = useI18n()
const { formatRelative, formatDateTime } = useDates()
const { typeLabel } = useMeasures()

function reason(rejection: Data.Device['lastRejections'][number]) {
  return t(`devices.reasons.${rejection.reason}`, {
    type: rejection.type ? typeLabel({ code: rejection.type }) : '',
  })
}
</script>

<template>
  <Head :title="`${t('devices.link')} · ${props.vivarium.name}`" />
  <SettingsHeader :vivarium="props.vivarium" />

  <div>
    <SettingsSection :title="t('devices.link')" :description="t('devices.description')">
      <div class="flex flex-col gap-4">
        <Empty v-if="props.devices.length === 0">
          <EmptyHeader>
            <EmptyMedia><Radio /></EmptyMedia>
            <EmptyDescription>
              {{ t('devices.empty') }}
              <template v-if="props.isOwner && !props.vivarium.isArchived">
                {{ t('devices.empty_owner') }}</template
              >
            </EmptyDescription>
          </EmptyHeader>
        </Empty>

        <Card v-else class="gap-0 py-0 text-base">
          <ul class="divide-y">
            <li
              v-for="device in props.devices"
              :key="device.id"
              class="flex items-start gap-3 px-4 py-3"
              :data-device="device.id"
            >
              <Radio class="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-medium wrap-anywhere">{{ device.name }}</span>
                  <Badge :variant="device.disabled ? 'outline' : 'secondary'">{{
                    device.disabled ? t('devices.disabled_badge') : t('devices.active')
                  }}</Badge>
                </div>
                <p class="text-sm text-muted-foreground">
                  <template v-if="device.lastSentAt">
                    <time
                      :datetime="device.lastSentAt"
                      :title="formatDateTime(device.lastSentAt)"
                      >{{
                        t('devices.last_send.at', { date: formatRelative(device.lastSentAt) })
                      }}</time
                    >
                    <template v-if="device.lastStatus">
                      ·
                      <span :data-status="device.lastStatus">{{
                        t(`devices.last_send.${device.lastStatus}`)
                      }}</span></template
                    >
                  </template>
                  <template v-else>{{ t('devices.last_send.never') }}</template>
                </p>
                <ul v-if="device.lastRejections.length > 0" class="text-sm text-destructive">
                  <li v-for="(rejection, index) in device.lastRejections" :key="index">
                    {{ reason(rejection) }}
                  </li>
                </ul>
              </div>
              <DeviceActions
                :vivarium-id="props.vivarium.id"
                :device="device"
                :is-owner="props.isOwner"
                :archived="props.vivarium.isArchived"
                :types="props.deviceTypes"
              />
            </li>
          </ul>
        </Card>
        <NewDeviceDialog
          v-if="props.isOwner && !props.vivarium.isArchived"
          :vivarium-id="props.vivarium.id"
        />
      </div>
    </SettingsSection>

    <template v-if="props.guide">
      <Separator />
      <SettingsSection :title="t('devices.guide.title')">
        <Card class="gap-0 py-0 text-base">
          <details class="group">
            <summary
              class="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset [&::-webkit-details-marker]:hidden"
            >
              <ChevronRight
                class="size-4 text-muted-foreground group-open:rotate-90"
                aria-hidden="true"
              />
              <span class="group-open:hidden">{{ t('devices.guide.show') }}</span>
              <span class="hidden group-open:inline">{{ t('devices.guide.hide') }}</span>
            </summary>
            <HomeAssistantGuide
              class="border-t p-4"
              :url="props.guide.url"
              :parameters="props.guide.parameters"
            />
          </details>
        </Card>
      </SettingsSection>
      <DeviceTokenDialog :guide="props.guide" />
    </template>
  </div>
</template>
