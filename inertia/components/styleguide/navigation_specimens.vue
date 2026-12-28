<script setup lang="ts">
import { CalendarCheck, LayoutDashboard, Settings } from '@lucide/vue'
import type { Data } from '@generated/data'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '~/components/ui/breadcrumb'
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from '~/components/ui/sidebar'
import LinkTabs from '~/components/link_tabs.vue'
import TopBar from '~/components/navigation/top_bar.vue'
import BottomBar from '~/components/navigation/bottom_bar.vue'
import VivariumMini from '~/components/vivariums/vivarium_mini.vue'
import VivariumSwitcher from '~/components/navigation/vivarium_switcher.vue'
import SpecimenGroup from '~/components/styleguide/specimen_group.vue'
import SpecimenRow from '~/components/styleguide/specimen_row.vue'

const vivariums = (
  [
    {
      id: 'salon',
      name: 'Aquarium du salon',
      kind: 'aquarium',
      waterType: 'fresh',
      volumeLiters: 180,
    },
    { id: 'recifal', name: 'Récifal', kind: 'aquarium', waterType: 'salt', volumeLiters: 300 },
    { id: 'dendrobates', name: 'Dendrobates', kind: 'terrarium', climate: 'tropical' },
    {
      id: 'mangrove',
      name: 'Mangrove',
      kind: 'paludarium',
      climate: 'tropical',
      volumeLiters: 120,
    },
  ] as const
).map((vivarium) => ({
  description: null,
  waterType: null,
  climate: null,
  lengthCm: null,
  widthCm: null,
  heightCm: null,
  volumeLiters: null,
  imageUrl: null,
  tankShape: 9 / 4,
  framing: null,
  isArchived: false,
  isOwner: true,
  ...vivarium,
})) as Data.Vivarium.Variants['forViewer'][]
const ranges = [
  { label: '24 heures', shortLabel: '24 h' },
  { label: '7 jours', shortLabel: '7 j' },
  { label: '30 jours', shortLabel: '30 j' },
  { label: '3 mois', shortLabel: '3 mois' },
].map((range, index) => ({ ...range, href: `?range=${index}#navigation`, current: index === 2 }))
const archived = { ...vivariums[2], isArchived: true }
</script>

<template>
  <SpecimenGroup id="navigation" title="Navigation">
    <SpecimenRow title="Barre latérale : entrée active, compteur">
      <SidebarProvider class="min-h-0 w-fit rounded-lg border">
        <Sidebar collapsible="none" class="rounded-lg">
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Bac</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton is-active>
                      <LayoutDashboard /><span>Tableau de bord</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton><CalendarCheck /><span>À faire</span></SidebarMenuButton>
                    <SidebarMenuBadge>3</SidebarMenuBadge>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton><Settings /><span>Réglages</span></SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
      </SidebarProvider>
    </SpecimenRow>
    <SpecimenRow title="Mini-cuve : eau douce, eau de mer, terrarium, paludarium">
      <div class="flex gap-4">
        <VivariumMini
          v-for="vivarium in vivariums"
          :key="vivarium.id"
          :vivarium="vivarium"
          class="size-10"
        />
      </div>
    </SpecimenRow>
    <SpecimenRow title="Sélecteur de bac, dans la barre latérale : bac ouvert, hors d'un bac">
      <SidebarProvider class="min-h-0 w-fit flex-wrap gap-4">
        <div
          v-for="current in [vivariums[0], null]"
          :key="current?.id"
          class="w-64 rounded-lg border bg-sidebar p-2"
        >
          <VivariumSwitcher :current="current" :vivariums="vivariums" />
        </div>
      </SidebarProvider>
    </SpecimenRow>
    <SpecimenRow title="Barres du haut et du bas, sur mobile : bac en service, bac archivé">
      <div
        v-for="{ vivarium, due } in [
          { vivarium: vivariums[0], due: 4 },
          { vivarium: archived, due: null },
        ]"
        :key="vivarium.id"
        class="w-full max-w-sm overflow-hidden rounded-lg border"
      >
        <TopBar :vivarium="vivarium" :vivariums="vivariums" />
        <div class="h-16 bg-background" />
        <BottomBar :vivarium="vivarium" section="todo" :due="due" class="border-t bg-card" />
      </div>
    </SpecimenRow>
    <SpecimenRow title="Onglets-liens, aux libellés courts">
      <LinkTabs label="Période" :tabs="ranges" same-page />
    </SpecimenRow>
    <SpecimenRow title="Fil d'Ariane">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="#navigation">Aquarium du salon</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Température</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </SpecimenRow>
  </SpecimenGroup>
</template>
