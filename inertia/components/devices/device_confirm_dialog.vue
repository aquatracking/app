<script setup lang="ts">
import { Form } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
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
 * Confirmation of an action of the menu of a sensor
 * (docs/features/12-sensors.md): regenerate its token, disable it,
 * delete it.
 */
const props = defineProps<{
  route: 'devices.regenerate_token' | 'devices.disable' | 'devices.destroy'
  params: { id: string; deviceId: string }
  title: string
  description: string
  submit: string
}>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        :route="props.route"
        :params="props.params"
        :options="{ preserveScroll: true }"
        class="contents"
        @success="open = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle class="wrap-anywhere">{{ props.title }}</AlertDialogTitle>
          <AlertDialogDescription>{{ props.description }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('devices.cancel') }}</AlertDialogCancel>
          <Button
            type="submit"
            :variant="props.route === 'devices.regenerate_token' ? 'default' : 'destructive'"
            :disabled="processing"
          >
            {{ props.submit }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
