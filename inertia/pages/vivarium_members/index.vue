<script setup lang="ts">
import { Crown, UserRound, Users } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Badge } from '~/components/ui/badge'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { Separator } from '~/components/ui/separator'
import SettingsHeader from '~/components/vivariums/settings_header.vue'
import SettingsSection from '~/components/settings_section.vue'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '~/components/ui/empty'
import ShareVivariumDialog from '~/components/vivarium_members/share_vivarium_dialog.vue'
import RemoveMemberDialog from '~/components/vivarium_members/remove_member_dialog.vue'
import LeaveVivariumDialog from '~/components/vivarium_members/leave_vivarium_dialog.vue'

defineOptions({ layout: AppLayout })

/**
 * Sharing of a vivarium (docs/features/11-sharing.md): the owner, then the
 * members from the oldest. The owner adds a member by email (not on an
 * archived vivarium) and removes members, whose emails only they see; a
 * member leaves the vivarium.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forDashboard']
  ownerName: string
  members: (Data.VivariumMember | Data.VivariumMember.Variants['forOwner'])[]
}>()

const { t } = useI18n()
const { formatDate } = useDates()
</script>

<template>
  <Head :title="`${t('vivarium_members.link')} · ${props.vivarium.name}`" />
  <SettingsHeader :vivarium="props.vivarium" />

  <div>
    <SettingsSection
      :title="t('vivarium_members.link')"
      :description="t('vivarium_members.description')"
    >
      <div class="flex flex-col gap-4">
        <ul class="divide-y rounded-xl border">
          <li class="flex items-center gap-3 px-4 py-3">
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
              aria-hidden="true"
              ><Crown class="size-4"
            /></span>
            <span class="min-w-0 flex-1 font-medium">{{ props.ownerName }}</span>
            <Badge variant="secondary">{{ t('vivarium_members.owner') }}</Badge>
          </li>
          <li
            v-for="member in props.members"
            :key="member.id"
            class="flex items-center gap-3 px-4 py-3"
          >
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
              aria-hidden="true"
              ><UserRound class="size-4"
            /></span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="font-medium">{{ member.displayName }}</span>
              <span class="truncate text-sm text-muted-foreground">
                <template v-if="'email' in member">{{ member.email }} · </template>
                {{ t('vivarium_members.member_since', { date: formatDate(member.memberSince) }) }}
              </span>
            </span>
            <RemoveMemberDialog
              v-if="props.vivarium.isOwner"
              :vivarium="props.vivarium"
              :member="member"
            />
          </li>
        </ul>

        <Empty v-if="props.vivarium.isOwner && props.members.length === 0">
          <EmptyHeader>
            <EmptyMedia><Users /></EmptyMedia>
            <EmptyDescription>{{ t('vivarium_members.empty') }}</EmptyDescription>
          </EmptyHeader>
        </Empty>
        <ShareVivariumDialog
          v-if="props.vivarium.isOwner && !props.vivarium.isArchived"
          :vivarium="props.vivarium"
        />
      </div>
    </SettingsSection>

    <template v-if="!props.vivarium.isOwner">
      <Separator />
      <SettingsSection :title="t('vivariums.settings.danger.title')" danger>
        <div
          class="flex flex-col gap-4 rounded-lg border border-destructive/30 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="flex flex-col gap-1">
            <p class="font-medium">{{ t('vivarium_members.leave') }}</p>
            <p class="text-sm text-muted-foreground">
              {{ t('vivarium_members.leave_description') }}
            </p>
          </div>
          <LeaveVivariumDialog :vivarium="props.vivarium" />
        </div>
      </SettingsSection>
    </template>
  </div>
</template>
