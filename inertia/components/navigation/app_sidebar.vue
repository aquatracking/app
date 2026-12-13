<script setup lang="ts">
import { computed, onMounted, onUnmounted, type Component } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import {
  CalendarDays,
  ChevronsUpDown,
  History,
  House,
  LayoutDashboard,
  ListChecks,
  LogOut,
  NotebookPen,
  Mail,
  PawPrint,
  Radio,
  Settings,
  Shield,
  SquareCheckBig,
  UserRound,
  Users,
} from '@lucide/vue'
import { Link } from '@adonisjs/inertia/vue'
import { urlFor } from '~/client'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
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
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '~/components/ui/sidebar'
import VivariumSwitcher from '~/components/navigation/vivarium_switcher.vue'

/**
 * Sidebar of the pages of a signed-in user (docs/ui.md,
 * docs/adr/0009-navigation-sidebar.md): the vivarium selector, the
 * global group (home, agenda), the sections of the context (a vivarium or the administration), then the
 * administration and the menu of the user.
 */
const props = defineProps<{ vivarium: Data.Vivarium.Variants['forViewer'] | null }>()

const { t } = useI18n()
const page = usePage()
const { isMobile, setOpenMobile } = useSidebar()

type Section = {
  label: string
  icon: Component
  href: string
  /** Pages of the section, to mark it as the current one */
  pages: string[]
}

/**
 * The pages of all the vivariums, always shown.
 */
const globalItems = computed<Section[]>(() => [
  {
    label: t('navigation.home'),
    icon: House,
    href: urlFor('vivariums.index'),
    pages: ['vivariums/index'],
  },
  {
    label: t('navigation.agenda'),
    icon: CalendarDays,
    href: urlFor('agenda.index'),
    pages: ['agenda/index'],
  },
])

const sections = computed<{ label: string; items: Section[] } | null>(() => {
  if (props.vivarium) {
    const params = { id: props.vivarium.id }
    const ownerOnly = props.vivarium.isOwner && !props.vivarium.isArchived
    return {
      label: props.vivarium.name,
      items: [
        {
          label: t('navigation.sections.dashboard'),
          icon: LayoutDashboard,
          href: urlFor('vivariums.show', params),
          pages: ['vivariums/show', 'charts/show'],
        },
        {
          label: t('navigation.sections.todo'),
          icon: SquareCheckBig,
          href: urlFor('todo.index', params),
          pages: ['todo/index'],
        },
        {
          label: t('vivariums.history'),
          icon: History,
          href: urlFor('measures.index', params),
          pages: ['measures/index'],
        },
        {
          label: t('log.title'),
          icon: NotebookPen,
          href: urlFor('log_entries.index', params),
          pages: ['log_entries/index'],
        },
        {
          label: t('population.title'),
          icon: PawPrint,
          href: urlFor('inhabitants.index', params),
          pages: ['inhabitants/index', 'inhabitants/show'],
        },
        ...(ownerOnly
          ? [
              {
                label: t('tracked_measures.link'),
                icon: ListChecks,
                href: urlFor('tracked_measures.index', params),
                pages: ['tracked_measures/index'],
              },
            ]
          : []),
        {
          label: t('devices.link'),
          icon: Radio,
          href: urlFor('devices.index', params),
          pages: ['devices/index'],
        },
        {
          label: t('vivarium_members.link'),
          icon: Users,
          href: urlFor('vivarium_members.index', params),
          pages: ['vivarium_members/index'],
        },
        ...(ownerOnly
          ? [
              {
                label: t('navigation.sections.settings'),
                icon: Settings,
                href: urlFor('vivariums.edit', params),
                pages: ['vivariums/edit'],
              },
            ]
          : []),
      ],
    }
  }
  if (page.component.startsWith('admin/')) {
    return {
      label: t('admin.title'),
      items: [
        {
          label: t('admin.users.title'),
          icon: Users,
          href: urlFor('admin.users.index'),
          pages: ['admin/users/index'],
        },
        {
          label: t('admin.invitations.title'),
          icon: Mail,
          href: urlFor('admin.invitations.index'),
          pages: ['admin/invitations/index'],
        },
      ],
    }
  }
  return null
})

const user = computed(() => page.props.user!)

/**
 * On mobile, the sidebar is a sheet over the page: it closes once a link
 * of it is followed.
 */
let removeListener: (() => void) | undefined
onMounted(() => {
  removeListener = router.on('navigate', () => {
    if (isMobile.value) setOpenMobile(false)
  })
})
onUnmounted(() => removeListener?.())
</script>

<template>
  <Sidebar collapsible="icon">
    <SidebarHeader>
      <VivariumSwitcher :current="props.vivarium" />
    </SidebarHeader>

    <SidebarContent>
      <SidebarGroup>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem v-for="item in globalItems" :key="item.href">
              <SidebarMenuButton
                as-child
                :is-active="item.pages.includes(page.component)"
                :tooltip="item.label"
              >
                <Link
                  :href="item.href"
                  :aria-current="item.pages.includes(page.component) ? 'page' : undefined"
                  data-global
                >
                  <component :is="item.icon" />
                  <span>{{ item.label }}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
      <SidebarGroup v-if="sections">
        <SidebarGroupLabel class="truncate">{{ sections.label }}</SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem v-for="section in sections.items" :key="section.href">
              <SidebarMenuButton
                as-child
                :is-active="section.pages.includes(page.component)"
                :tooltip="section.label"
              >
                <Link
                  :href="section.href"
                  :aria-current="section.pages.includes(page.component) ? 'page' : undefined"
                >
                  <component :is="section.icon" />
                  <span>{{ section.label }}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>

    <SidebarFooter>
      <SidebarMenu>
        <SidebarMenuItem v-if="user.isAdmin">
          <SidebarMenuButton
            as-child
            :is-active="page.component.startsWith('admin/')"
            :tooltip="t('admin.title')"
          >
            <Link route="admin.users.index"
              ><Shield /><span>{{ t('admin.title') }}</span></Link
            >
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
              :side="isMobile ? 'top' : 'right'"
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
    <SidebarRail />
  </Sidebar>
</template>
