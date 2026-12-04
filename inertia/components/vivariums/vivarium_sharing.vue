<script setup lang="ts">
import { Users } from '@lucide/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'

/**
 * Sharing of a vivarium on its card and its header
 * (docs/features/11-sharing.md): "Shared by" its owner for a member,
 * "Shared with N people" for the owner, nothing when it is not shared.
 */
const props = defineProps<{
  vivarium: Pick<Data.Vivarium.Variants['forDashboard'], 'isOwner' | 'ownerName' | 'membersCount'>
}>()

const { t } = useI18n()
</script>

<template>
  <p
    v-if="!props.vivarium.isOwner || props.vivarium.membersCount > 0"
    class="flex items-center gap-1.5"
  >
    <Users class="size-4 shrink-0" aria-hidden="true" />
    {{
      props.vivarium.isOwner
        ? t('vivariums.shared_with', { count: props.vivarium.membersCount })
        : t('vivariums.shared_by', { name: props.vivarium.ownerName })
    }}
  </p>
</template>
