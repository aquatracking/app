<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import AppLayout from '~/layouts/app.vue'
import { Mail } from '@lucide/vue'
import { Badge } from '~/components/ui/badge'
import { useDates } from '~/composables/use_dates'
import { useI18n } from '~/composables/use_i18n'
import PageHeader from '~/components/page_header.vue'
import AdminTabs from '~/components/admin/admin_tabs.vue'
import InviteDialog from '~/components/admin/invite_dialog.vue'
import GeneratedLinkDialog from '~/components/admin/generated_link_dialog.vue'
import InvitationActions from '~/components/admin/invitation_actions.vue'
import { Card } from '~/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '~/components/ui/empty'
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from '~/components/ui/table'

defineOptions({ layout: AppLayout })

const props = defineProps<{ invitations: Data.Invitation.Variants['forAdmin'][] }>()

const { t } = useI18n()
const { formatDateTime } = useDates()
</script>

<template>
  <Head :title="t('admin.invitations.title')" />
  <div class="flex flex-col gap-6">
    <PageHeader :title="t('admin.invitations.title')">
      <template #actions><InviteDialog /></template>
    </PageHeader>
    <AdminTabs />

    <!-- Below "md", one card per invitation: the table would scroll horizontally -->
    <Empty v-if="props.invitations.length === 0" class="md:hidden">
      <EmptyHeader>
        <EmptyMedia><Mail /></EmptyMedia>
        <EmptyDescription>{{ t('admin.invitations.empty') }}</EmptyDescription>
      </EmptyHeader>
    </Empty>
    <ul v-else class="flex flex-col gap-3 md:hidden">
      <li v-for="invitation in props.invitations" :key="invitation.id">
        <Card class="gap-3 p-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="min-w-0 font-medium break-all">{{ invitation.email }}</h2>
            <InvitationActions :invitation="invitation" />
          </div>
          <div>
            <Badge :variant="invitation.expired ? 'destructive' : 'secondary'">
              {{
                invitation.expired ? t('admin.invitations.expired') : t('admin.invitations.pending')
              }}
            </Badge>
          </div>
          <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            <dt class="text-muted-foreground">{{ t('admin.invitations.invited_by') }}</dt>
            <dd>{{ invitation.invitedByName ?? '—' }}</dd>
            <dt class="text-muted-foreground">{{ t('admin.invitations.expires_at') }}</dt>
            <dd>{{ formatDateTime(invitation.expiresAt) }}</dd>
          </dl>
        </Card>
      </li>
    </ul>

    <Table class="hidden md:table">
      <TableHeader>
        <TableRow>
          <TableHead>{{ t('admin.invitations.email') }}</TableHead>
          <TableHead>{{ t('admin.invitations.invited_by') }}</TableHead>
          <TableHead>{{ t('admin.invitations.expires_at') }}</TableHead>
          <TableHead>{{ t('admin.invitations.status') }}</TableHead>
          <TableHead class="w-12"
            ><span class="sr-only">{{ t('admin.actions') }}</span></TableHead
          >
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="invitation in props.invitations" :key="invitation.id">
          <TableCell class="min-w-40 font-medium whitespace-normal wrap-anywhere">{{
            invitation.email
          }}</TableCell>
          <TableCell class="whitespace-normal wrap-anywhere">{{
            invitation.invitedByName ?? '—'
          }}</TableCell>
          <TableCell>{{ formatDateTime(invitation.expiresAt) }}</TableCell>
          <TableCell>
            <Badge :variant="invitation.expired ? 'destructive' : 'secondary'">
              {{
                invitation.expired ? t('admin.invitations.expired') : t('admin.invitations.pending')
              }}
            </Badge>
          </TableCell>
          <TableCell>
            <div class="flex justify-end"><InvitationActions :invitation="invitation" /></div>
          </TableCell>
        </TableRow>
        <TableEmpty v-if="props.invitations.length === 0" :colspan="5">
          {{ t('admin.invitations.empty') }}
        </TableEmpty>
      </TableBody>
    </Table>
    <GeneratedLinkDialog />
  </div>
</template>
