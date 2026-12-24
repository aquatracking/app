<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import { useI18n } from '~/composables/use_i18n'
import LinkTabs from '~/components/link_tabs.vue'

/**
 * The two pages of the administration, on a mobile screen: the sidebar
 * has them on desktop (docs/ui.md, "Mobile").
 */
const { t } = useI18n()
const page = usePage()

const tabs = computed(() => [
  {
    label: t('admin.users.title'),
    href: urlFor('admin.users.index'),
    current: page.component === 'admin/users/index',
  },
  {
    label: t('admin.invitations.title'),
    href: urlFor('admin.invitations.index'),
    current: page.component === 'admin/invitations/index',
  },
])
</script>

<template>
  <LinkTabs class="md:hidden" :label="t('admin.title')" :tabs="tabs" />
</template>
