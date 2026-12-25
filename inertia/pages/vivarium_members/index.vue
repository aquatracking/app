<script setup lang="ts">
import { Crown, UserRound } from '@lucide/vue'
import { Head } from '@inertiajs/vue3'
import AppLayout from '~/layouts/app.vue'
import type { Data } from '@generated/data'
import { Card, CardContent } from '~/components/ui/card'
import { useI18n } from '~/composables/use_i18n'
import { useDates } from '~/composables/use_dates'
import { Separator } from '~/components/ui/separator'
import SettingsHeader from '~/components/vivariums/settings_header.vue'
import SettingsSection from '~/components/settings_section.vue'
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
        <Card class="gap-0 py-0 text-base">
          <ul class="divide-y">
            <li class="flex items-center gap-3 px-4 py-3">
              <Crown class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span class="flex min-w-0 flex-1 flex-col wrap-anywhere">
                <span class="font-medium">{{ props.ownerName }}</span>
                <span class="text-sm text-muted-foreground">{{ t('vivarium_members.owner') }}</span>
              </span>
            </li>
            <li
              v-for="member in props.members"
              :key="member.id"
              class="flex items-center gap-3 px-4 py-3"
            >
              <UserRound class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span class="flex min-w-0 flex-1 flex-col wrap-anywhere">
                <span class="font-medium">{{ member.displayName }}</span>
                <span class="text-sm text-muted-foreground">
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
          <p
            v-if="props.vivarium.isOwner && props.members.length === 0"
            class="border-t px-4 py-3 text-sm text-muted-foreground"
          >
            {{ t('vivarium_members.empty') }}
          </p>
        </Card>
        <ShareVivariumDialog
          v-if="props.vivarium.isOwner && !props.vivarium.isArchived"
          :vivarium="props.vivarium"
        />
      </div>
    </SettingsSection>

    <template v-if="!props.vivarium.isOwner">
      <Separator />
      <SettingsSection
        :title="t('vivarium_members.leave')"
        :description="t('vivarium_members.leave_description')"
      >
        <Card class="text-base">
          <CardContent>
            <LeaveVivariumDialog :vivarium="props.vivarium" />
          </CardContent>
        </Card>
      </SettingsSection>
    </template>
  </div>
</template>
