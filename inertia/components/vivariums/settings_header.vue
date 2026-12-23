<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import LinkTabs from '~/components/link_tabs.vue'
import PageHeader from '~/components/page_header.vue'
import { SETTINGS_ROUTES, settingsTabOf, settingsTabs } from '#helpers/navigation'

/**
 * Header of the four pages of the settings of a vivarium
 * (docs/features/19-interface-redesign.md, "Réglages"): the same title,
 * then the tabs the user can open. Without action: each is in its section.
 */
const props = defineProps<{ vivarium: Data.Vivarium.Variants['forViewer'] }>()

const { t } = useI18n()
const page = usePage()

const tabs = computed(() =>
  settingsTabs(props.vivarium).map((tab) => ({
    label: t(`navigation.settings.${tab}`),
    href: urlFor(SETTINGS_ROUTES[tab], { id: props.vivarium.id }),
    current: settingsTabOf(page.component) === tab,
  }))
)
</script>

<template>
  <PageHeader :title="t('navigation.sections.settings')" />
  <LinkTabs :label="t('navigation.sections.settings')" :tabs="tabs" />
</template>
