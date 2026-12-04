<script setup lang="ts">
import { PanelLeft } from '@lucide/vue'
import { Button } from '~/components/ui/button'
import { useSidebar } from '~/components/ui/sidebar'
import { useI18n } from '~/composables/use_i18n'

/**
 * Button of the top bar: opens the sidebar on mobile, collapses or
 * expands it on desktop (also with Ctrl/⌘+B).
 */
const { toggleSidebar } = useSidebar()
const { t } = useI18n()
</script>

<template>
  <Button
    variant="ghost"
    size="icon-sm"
    class="-ml-1"
    :title="t('navigation.toggle')"
    @click="toggleSidebar"
  >
    <PanelLeft />
    <span class="sr-only">{{ t('navigation.toggle') }}</span>
  </Button>
</template>
