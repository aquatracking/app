<script setup lang="ts">
import { CalendarCheck, LayoutDashboard, Settings } from '@lucide/vue'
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
import SpecimenGroup from '~/components/styleguide/specimen_group.vue'
import SpecimenRow from '~/components/styleguide/specimen_row.vue'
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
