<script setup lang="ts">
import MoreButton from '~/components/more_button.vue'
import { useI18n } from '~/composables/use_i18n'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'

/**
 * Header of a page (docs/ui.md): its title, with a "badge" beside it, a
 * description and details below ("default"), then at most
 * one primary action ("actions"), last, after the other actions of the
 * page in a "⋯" menu ("menu", made of DropdownMenuItem).
 */
const props = defineProps<{ title: string; description?: string }>()

const { t } = useI18n()
</script>

<template>
  <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 class="text-2xl font-semibold tracking-tight">{{ props.title }}</h1>
        <slot name="badge" />
      </div>
      <p v-if="props.description" class="text-muted-foreground">{{ props.description }}</p>
      <slot />
    </div>
    <div v-if="$slots.actions || $slots.menu" class="flex shrink-0 items-center gap-2">
      <DropdownMenu v-if="$slots.menu">
        <DropdownMenuTrigger as-child>
          <MoreButton
            :label="t('navigation.more_actions')"
            :class="{
              'my-0 mr-0 max-md:[&:has(+[data-floating])]:-mr-3.5': $slots.actions,
            }"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="min-w-48">
          <slot name="menu" />
        </DropdownMenuContent>
      </DropdownMenu>
      <slot name="actions" />
    </div>
  </header>
</template>
