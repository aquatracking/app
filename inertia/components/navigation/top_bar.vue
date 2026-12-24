<script setup lang="ts">
import { House } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { useI18n } from '~/composables/use_i18n'
import VivariumSwitcher from '~/components/navigation/vivarium_switcher.vue'

/**
 * Top bar of the pages of a vivarium on a mobile screen (docs/ui.md): the
 * home page and the selector.
 */
const props = defineProps<{
  vivarium: Data.Vivarium.Variants['forViewer']
  vivariums?: Data.Vivarium.Variants['forNavigation'][]
}>()

const { t } = useI18n()
</script>

<template>
  <div
    class="flex h-14.5 shrink-0 items-center gap-1 border-b bg-background px-2 text-foreground"
    data-top-bar
  >
    <Button variant="ghost" size="icon" as-child>
      <Link route="vivariums.index" :aria-label="t('navigation.home')"><House /></Link>
    </Button>
    <VivariumSwitcher :current="props.vivarium" :vivariums="props.vivariums" bar />
  </div>
</template>
