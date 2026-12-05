<script setup lang="ts">
import { computed, ref } from 'vue'
import { Ellipsis, KeyRound, Pencil, Power, PowerOff, Trash2, Eraser } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useRouter } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import ResponsiveDialog from '~/components/responsive_dialog.vue'
import DeviceNameForm from '~/components/devices/device_name_form.vue'
import DeviceConfirmDialog from '~/components/devices/device_confirm_dialog.vue'
import DeletePeriodDialog from '~/components/devices/delete_period_dialog.vue'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

/**
 * Menu of a sensor (docs/features/12-sensors.md): deleting measures over
 * a period, for the owner and the members, then, for the owner, renaming
 * it, a new token, disabling or re-enabling it, and deleting it when it
 * has no measure. On an archived vivarium, only disabling and deleting
 * remain.
 */
const props = defineProps<{
  vivariumId: string
  device: Data.Device
  isOwner: boolean
  archived: boolean
  types: { code: string }[]
}>()

const { t } = useI18n()
const router = useRouter()
const params = { id: props.vivariumId, deviceId: props.device.id }

const renaming = ref(false)
const regenerating = ref(false)
const disabling = ref(false)
const deleting = ref(false)
const deletingPeriod = ref(false)

const canDeletePeriod = computed(() => !props.archived && props.device.hasMeasures)

/**
 * Whether the menu has at least one action.
 */
const hasActions = computed(
  () =>
    canDeletePeriod.value ||
    (props.isOwner && (!props.archived || !props.device.disabled || !props.device.hasMeasures))
)

function enable() {
  router.post({ route: 'devices.enable', routeParams: params }, {}, { preserveScroll: true })
}
</script>

<template>
  <DropdownMenu v-if="hasActions">
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="t('devices.actions', { name: props.device.name })"
      >
        <Ellipsis />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="min-w-48">
      <DropdownMenuItem v-if="canDeletePeriod" @select="deletingPeriod = true">
        <Eraser />{{ t('devices.menu.delete_measures') }}
      </DropdownMenuItem>
      <template v-if="props.isOwner">
        <template v-if="!props.archived">
          <DropdownMenuItem @select="renaming = true">
            <Pencil />{{ t('devices.menu.rename') }}
          </DropdownMenuItem>
          <DropdownMenuItem v-if="!props.device.disabled" @select="regenerating = true">
            <KeyRound />{{ t('devices.menu.regenerate_token') }}
          </DropdownMenuItem>
          <DropdownMenuItem v-else @select="enable">
            <Power />{{ t('devices.menu.enable') }}
          </DropdownMenuItem>
        </template>
        <DropdownMenuItem v-if="!props.device.disabled" @select="disabling = true">
          <PowerOff />{{ t('devices.menu.disable') }}
        </DropdownMenuItem>
        <template v-if="!props.device.hasMeasures">
          <DropdownMenuSeparator v-if="!props.archived || !props.device.disabled" />
          <DropdownMenuItem variant="destructive" @select="deleting = true">
            <Trash2 />{{ t('devices.menu.delete') }}
          </DropdownMenuItem>
        </template>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>

  <ResponsiveDialog
    v-if="props.isOwner"
    v-model:open="renaming"
    :title="t('devices.rename_title', { name: props.device.name })"
  >
    <DeviceNameForm
      :vivarium-id="props.vivariumId"
      :device="props.device"
      @success="renaming = false"
      @cancel="renaming = false"
    />
  </ResponsiveDialog>
  <DeviceConfirmDialog
    v-if="props.isOwner"
    v-model:open="regenerating"
    route="devices.regenerate_token"
    :params="params"
    :title="t('devices.regenerate_confirm.title', { name: props.device.name })"
    :description="t('devices.regenerate_confirm.description')"
    :submit="t('devices.regenerate_confirm.submit')"
  />
  <DeviceConfirmDialog
    v-if="props.isOwner"
    v-model:open="disabling"
    route="devices.disable"
    :params="params"
    :title="t('devices.disable_confirm.title', { name: props.device.name })"
    :description="t('devices.disable_confirm.description')"
    :submit="t('devices.disable_confirm.submit')"
  />
  <DeviceConfirmDialog
    v-if="props.isOwner"
    v-model:open="deleting"
    route="devices.destroy"
    :params="params"
    :title="t('devices.delete_confirm.title', { name: props.device.name })"
    :description="t('devices.delete_confirm.description')"
    :submit="t('devices.delete_confirm.submit')"
  />
  <DeletePeriodDialog
    v-if="deletingPeriod"
    v-model:open="deletingPeriod"
    :vivarium-id="props.vivariumId"
    :device="props.device"
    :types="props.types"
  />
</template>
