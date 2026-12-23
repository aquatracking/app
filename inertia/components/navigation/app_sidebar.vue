<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { ChevronsUpDown, LogOut, Mail, PanelLeft, Shield, UserRound, Users } from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import { urlFor } from '~/client'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { SECTIONS, sectionOf } from '#helpers/navigation'
import { useSections, type NavigationItem } from '~/composables/use_sections'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '~/components/ui/sidebar'
import DueText from '~/components/navigation/due_text.vue'
import VivariumSwitcher from '~/components/navigation/vivarium_switcher.vue'

/**
 * Sidebar of the pages of a signed-in user (docs/ui.md,
 * docs/adr/0009-navigation-sidebar.md), from 768 px: the vivarium
 * selector, the global group (home, agenda), the sections of the context
 * (a vivarium or the administration), then the administration, its
 * collapsing into icons and the menu of the user.
 */
const props = defineProps<{ vivarium: Data.Vivarium.Variants['forViewer'] | null }>()

const { t } = useI18n()
const page = usePage()
const { open, toggleSidebar } = useSidebar()
const { sectionItems, globalItems } = useSections()

interface Entry extends NavigationItem {
  current: boolean
  due?: number | null
}
interface Group {
  label: string
  global?: boolean
  items: Entry[]
}

/**
 * The number due is that of the open vivarium, on "To do", or the total
 * of the vivariums in service, on "Agenda", outside a vivarium.
 */
const groups = computed<Group[]>(() => {
  const { home, agenda } = globalItems()
  const global: Group = {
    label: t('navigation.all_vivariums'),
    global: true,
    items: [
      { ...home, current: page.component === 'vivariums/index' },
      {
        ...agenda,
        current: page.component === 'agenda/index',
        due: props.vivarium ? null : page.props.dueCount,
      },
    ],
  }
  if (props.vivarium) {
    const items = sectionItems(props.vivarium)
    return [
      global,
      {
        label: props.vivarium.name,
        items: SECTIONS.map((section) => ({
          ...items[section],
          current: sectionOf(page.component) === section,
          due: section === 'todo' ? page.props.dueCount : null,
        })),
      },
    ]
  }
  if (page.component.startsWith('admin/')) {
    return [
      global,
      {
        label: t('admin.title'),
        items: [
          {
            label: t('admin.users.title'),
            icon: Users,
            href: urlFor('admin.users.index'),
            current: page.component === 'admin/users/index',
          },
          {
            label: t('admin.invitations.title'),
            icon: Mail,
            href: urlFor('admin.invitations.index'),
            current: page.component === 'admin/invitations/index',
          },
        ],
      },
    ]
  }
  return [global]
})

/**
 * Collapsed, the number due is only in the tooltip.
 */
function tooltip({ label, due }: Entry) {
  return due ? `${label} · ${t('navigation.due', { count: due })}` : label
}

const user = computed(() => page.props.user!)

const collapseLabel = computed(() => t(open.value ? 'navigation.collapse' : 'navigation.expand'))
</script>

<template>
  <Sidebar collapsible="icon">
    <SidebarHeader>
      <VivariumSwitcher :current="props.vivarium" />
    </SidebarHeader>

    <SidebarContent>
      <nav v-for="group in groups" :key="group.label" :aria-label="group.label">
        <SidebarGroup>
          <SidebarGroupLabel v-if="!group.global" class="truncate">{{
            group.label
          }}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem v-for="item in group.items" :key="item.href">
                <SidebarMenuButton as-child :is-active="item.current" :tooltip="tooltip(item)">
                  <Link
                    :href="item.href"
                    :aria-current="item.current ? 'page' : undefined"
                    :data-global="group.global ? '' : undefined"
                  >
                    <component :is="item.icon" />
                    <span>{{ item.label }}<DueText :due="item.due ?? null" /></span>
                  </Link>
                </SidebarMenuButton>
                <SidebarMenuBadge v-if="item.due" aria-hidden="true">{{
                  item.due
                }}</SidebarMenuBadge>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </nav>
    </SidebarContent>

    <SidebarFooter>
      <SidebarMenu>
        <SidebarMenuItem v-if="user.isAdmin">
          <SidebarMenuButton
            as-child
            :is-active="page.component.startsWith('admin/')"
            :tooltip="t('admin.title')"
          >
            <Link
              route="admin.users.index"
              :aria-current="page.component.startsWith('admin/') ? 'true' : undefined"
              ><Shield /><span>{{ t('admin.title') }}</span></Link
            >
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton :tooltip="collapseLabel" @click="toggleSidebar">
            <PanelLeft /><span>{{ collapseLabel }}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <SidebarMenuButton
                size="lg"
                class="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <span
                  class="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-sidebar-accent-foreground"
                >
                  <UserRound class="size-4" />
                </span>
                <span class="grid flex-1 text-left text-sm leading-tight">
                  <span class="truncate font-medium">{{ user.firstName }} {{ user.lastName }}</span>
                  <span class="truncate text-xs text-muted-foreground">{{ user.email }}</span>
                </span>
                <ChevronsUpDown class="ml-auto" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              class="w-(--reka-dropdown-menu-trigger-width) min-w-56"
              side="right"
              align="end"
              :side-offset="4"
            >
              <DropdownMenuLabel class="truncate font-normal text-muted-foreground">{{
                user.email
              }}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem as-child>
                <Link route="profile.edit"><UserRound />{{ t('profile.title') }}</Link>
              </DropdownMenuItem>
              <DropdownMenuItem as-child>
                <Link route="session.destroy" as="button" class="w-full"
                  ><LogOut />{{ t('auth.logout') }}</Link
                >
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarFooter>
  </Sidebar>
</template>
