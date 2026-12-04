<script setup lang="ts">
import { ref } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Ellipsis, KeyRound, ShieldMinus, ShieldPlus, Trash2 } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useRouter } from '@adonisjs/inertia/vue'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import DeleteUserDialog from '~/components/admin/delete_user_dialog.vue'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

/**
 * Menu of an account of the administration: password reset link,
 * administrator rights and deletion, neither of these two on one's own
 * account. Shared by the table and the cards.
 */
const props = defineProps<{
  user: Pick<
    Data.User.Variants['forAdmin'],
    'id' | 'email' | 'displayName' | 'isAdmin' | 'sharedVivariumsCount'
  >
}>()

const { t } = useI18n()
const page = usePage()
const router = useRouter()
const deleting = ref(false)

function createPasswordReset() {
  router.post({ route: 'admin.users.create_password_reset', routeParams: { id: props.user.id } })
}

function toggleAdmin() {
  router.put(
    { route: 'admin.users.toggle_admin', routeParams: { id: props.user.id } },
    { isAdmin: !props.user.isAdmin }
  )
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        size="icon-sm"
        :aria-label="t('admin.row_actions', { name: props.user.displayName })"
      >
        <Ellipsis />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="min-w-52">
      <DropdownMenuItem @select="createPasswordReset">
        <KeyRound />{{ t('admin.users.password_reset') }}
      </DropdownMenuItem>
      <template v-if="props.user.id !== page.props.user?.id">
        <DropdownMenuItem @select="toggleAdmin">
          <component :is="props.user.isAdmin ? ShieldMinus : ShieldPlus" />
          {{ props.user.isAdmin ? t('admin.users.remove_admin') : t('admin.users.make_admin') }}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" @select="deleting = true">
          <Trash2 />{{ t('admin.users.delete') }}
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
  <DeleteUserDialog
    v-if="props.user.id !== page.props.user?.id"
    v-model:open="deleting"
    :user="props.user"
  />
</template>
