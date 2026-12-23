<script setup lang="ts">
import { ref } from 'vue'
import { LogOut } from '@lucide/vue'
import type { Data } from '@generated/data'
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
  AlertDialogTrigger,
} from '~/components/ui/alert-dialog'

/**
 * A member leaves the vivarium, after confirmation, and goes back to the
 * home page (docs/features/11-sharing.md).
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium.Variants['forDashboard'], 'id' | 'name' | 'ownerName'>
}>()

const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <AlertDialog v-model:open="open">
    <AlertDialogTrigger as-child>
      <Button variant="secondary">
        <LogOut />
        {{ t('vivarium_members.leave') }}
      </Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        route="vivarium_members.leave"
        :params="{ id: props.vivarium.id }"
        class="contents"
        @success="open = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            t('vivarium_members.leave_confirm.title', { name: props.vivarium.name })
          }}</AlertDialogTitle>
          <AlertDialogDescription>{{
            t('vivarium_members.leave_confirm.description', { owner: props.vivarium.ownerName })
          }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('vivariums.form.cancel') }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('vivarium_members.leave_confirm.submit') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
