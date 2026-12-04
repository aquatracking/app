<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Archive, Check, ChevronsUpDown, Fish, LayoutGrid, Plus } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { Badge } from '~/components/ui/badge'
import { useI18n } from '~/composables/use_i18n'
import { useVivarium } from '~/composables/use_vivarium'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '~/components/ui/sidebar'
import VivariumPicture from '~/components/vivariums/vivarium_picture.vue'

/**
 * Selector of the sidebar (docs/ui.md): the open vivarium, archived or
 * not, and in its menu the vivariums in service of the user, then the
 * home page, the archived vivariums and the creation of a vivarium.
 */
const props = defineProps<{ current: Data.Vivarium | null }>()

const { t } = useI18n()
const page = usePage()
const { isMobile } = useSidebar()
const { profileLabel } = useVivarium()

const vivariums = computed(() => page.props.navigationVivariums ?? [])
</script>

<template>
  <SidebarMenu>
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <SidebarMenuButton
            size="lg"
            class="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          >
            <span
              class="flex aspect-square size-8 shrink-0 items-center justify-center overflow-hidden rounded-md"
              :class="{ 'bg-primary text-primary-foreground': !props.current }"
            >
              <VivariumPicture v-if="props.current" :vivarium="props.current" avatar />
              <Fish v-else class="size-4" />
            </span>
            <span class="grid flex-1 text-left text-sm leading-tight">
              <span class="truncate font-medium">{{
                props.current ? props.current.name : t('navigation.all_vivariums')
              }}</span>
              <span class="truncate text-xs text-muted-foreground">
                <template v-if="props.current?.isArchived">{{ t('navigation.archived') }}</template>
                <template v-else-if="props.current">{{ profileLabel(props.current) }}</template>
                <template v-else>{{ t('navigation.choose_vivarium') }}</template>
              </span>
            </span>
            <ChevronsUpDown class="ml-auto" />
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          class="w-(--reka-dropdown-menu-trigger-width) min-w-60"
          :side="isMobile ? 'bottom' : 'right'"
          align="start"
          :side-offset="4"
        >
          <DropdownMenuLabel v-if="vivariums.length > 0" class="text-xs text-muted-foreground">
            {{ t('navigation.vivariums') }}
          </DropdownMenuLabel>
          <DropdownMenuGroup>
            <DropdownMenuItem
              v-for="vivarium in vivariums"
              :key="vivarium.id"
              as-child
              class="gap-2 p-2"
            >
              <Link route="vivariums.show" :params="{ id: vivarium.id }">
                <span class="flex size-6 shrink-0 overflow-hidden rounded-sm">
                  <VivariumPicture :vivarium="vivarium" avatar />
                </span>
                <span class="truncate">{{ vivarium.name }}</span>
                <Check v-if="props.current?.id === vivarium.id" class="ml-auto" />
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem v-if="props.current?.isArchived" as-child class="gap-2 p-2">
              <Link route="vivariums.show" :params="{ id: props.current.id }">
                <span class="flex size-6 shrink-0 overflow-hidden rounded-sm">
                  <VivariumPicture :vivarium="props.current" avatar />
                </span>
                <span class="truncate">{{ props.current.name }}</span>
                <Badge variant="outline" class="ml-auto">{{ t('navigation.archived') }}</Badge>
              </Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator v-if="vivariums.length > 0 || props.current?.isArchived" />
          <DropdownMenuItem as-child class="gap-2 p-2">
            <Link route="vivariums.index"><LayoutGrid />{{ t('navigation.all_vivariums') }}</Link>
          </DropdownMenuItem>
          <DropdownMenuItem as-child class="gap-2 p-2">
            <Link route="vivariums.archived"><Archive />{{ t('vivariums.archived_title') }}</Link>
          </DropdownMenuItem>
          <DropdownMenuItem as-child class="gap-2 p-2">
            <Link route="vivariums.create"><Plus />{{ t('vivariums.create') }}</Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  </SidebarMenu>
</template>
