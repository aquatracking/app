<script setup lang="ts">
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
 * Asked before closing a window whose photos are leaving
 * (docs/features/22-gallery.md). It goes in that window: outside, the
 * panel of a mobile, mounted later, would cover it.
 */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ stop: [] }>()

const { t } = useI18n()
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ t('photos.upload.stop_title') }}</AlertDialogTitle>
        <AlertDialogDescription>{{ t('photos.upload.stop_description') }}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel type="button">{{ t('photos.upload.stop_cancel') }}</AlertDialogCancel>
        <Button type="button" variant="destructive" @click="emit('stop')">
          {{ t('photos.upload.stop_submit') }}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
