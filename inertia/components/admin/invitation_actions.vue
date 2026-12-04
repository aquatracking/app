<script setup lang="ts">
import { ref } from 'vue'
import { Ellipsis, RefreshCw, Trash2 } from '@lucide/vue'
import { Form, useRouter } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

/**
 * Menu of an invitation: renew it, or revoke it after a confirmation.
 * Shared by the table and the cards of the administration.
 */
const props = defineProps<{
  invitation: Pick<Data.Invitation.Variants['forAdmin'], 'id' | 'email'>
}>()

const { t } = useI18n()
const router = useRouter()
const revoking = ref(false)

function renew() {
  router.post({ route: 'admin.invitations.renew', routeParams: { id: props.invitation.id } })
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="t('admin.row_actions', { name: props.invitation.email })"
      >
        <Ellipsis />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem @select="renew"
        ><RefreshCw />{{ t('admin.invitations.renew') }}</DropdownMenuItem
      >
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" @select="revoking = true">
        <Trash2 />{{ t('admin.invitations.revoke') }}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
  <AlertDialog v-model:open="revoking">
    <AlertDialogContent>
      <Form
        v-slot="{ processing }"
        route="admin.invitations.destroy"
        :params="{ id: props.invitation.id }"
        class="contents"
        @success="revoking = false"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{{
            t('admin.invitations.revoke_title', { email: props.invitation.email })
          }}</AlertDialogTitle>
          <AlertDialogDescription>{{
            t('admin.invitations.revoke_description')
          }}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel type="button">{{ t('admin.cancel') }}</AlertDialogCancel>
          <Button type="submit" variant="destructive" :disabled="processing">
            {{ t('admin.invitations.revoke_submit') }}
          </Button>
        </AlertDialogFooter>
      </Form>
    </AlertDialogContent>
  </AlertDialog>
</template>
