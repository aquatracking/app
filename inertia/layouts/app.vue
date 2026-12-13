<script setup lang="ts">
import { computed } from 'vue'
import { Head, usePage } from '@inertiajs/vue3'
import { Form, Link } from '@adonisjs/inertia/vue'
import { urlFor } from '~/client'
import type { Data } from '@generated/data'
import { Button } from '~/components/ui/button'
import { Separator } from '~/components/ui/separator'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'
import { Alert, AlertDescription } from '~/components/ui/alert'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '~/components/ui/breadcrumb'
import { SidebarInset, SidebarProvider } from '~/components/ui/sidebar'
import AppSidebar from '~/components/navigation/app_sidebar.vue'
import SidebarToggle from '~/components/navigation/sidebar_toggle.vue'
import IsolatedLayout from '~/layouts/isolated.vue'
import FlashNotification from '~/components/flash_notification.vue'

/**
 * Layout of the pages of a signed-in user (docs/ui.md): the sidebar, then
 * a top bar with the breadcrumb and, on a page of an archived vivarium,
 * its banner. The error pages also use it, without a session: they are
 * then shown as an isolated page.
 */
const { t } = useI18n()
const { typeLabel } = useMeasures()
const page = usePage()

/**
 * The vivarium of the page, on every page of a vivarium. "vivariums/edit",
 * "measures/index" and "tracked_measures/index" send the same variant.
 */
const vivarium = computed(() => {
  const props = page.props as { vivarium?: Data.Vivarium.Variants['forViewer'] }
  return page.component !== 'vivariums/create' && props.vivarium?.id ? props.vivarium : null
})

type Crumb = { label: string; href?: string }

/**
 * Breadcrumb of the page: where it is in the navigation, the last item
 * being the page itself.
 */
const breadcrumb = computed<Crumb[]>(() => {
  const home = { label: t('vivariums.title'), href: urlFor('vivariums.index') }
  if (vivarium.value) {
    const root = {
      label: vivarium.value.name,
      href: urlFor('vivariums.show', { id: vivarium.value.id }),
    }
    const props = page.props as {
      measureType?: { code: string }
      inhabitant?: { displayName: string }
    }
    if (page.component === 'inhabitants/show' && props.inhabitant) {
      return [
        root,
        {
          label: t('population.title'),
          href: urlFor('inhabitants.index', { id: vivarium.value.id }),
        },
        { label: props.inhabitant.displayName },
      ]
    }
    const section = {
      'todo/index': t('routine.title'),
      'measures/index': t('vivariums.history'),
      'log_entries/index': t('log.title'),
      'inhabitants/index': t('population.title'),
      'tracked_measures/index': t('tracked_measures.link'),
      'vivarium_members/index': t('vivarium_members.link'),
      'vivariums/edit': t('navigation.sections.settings'),
      'charts/show': props.measureType ? typeLabel(props.measureType) : undefined,
    }[page.component]
    return section ? [root, { label: section }] : [{ label: vivarium.value.name }]
  }
  if (page.component.startsWith('admin/')) {
    return [
      { label: t('admin.title') },
      {
        label: page.component.startsWith('admin/users')
          ? t('admin.users.title')
          : t('admin.invitations.title'),
      },
    ]
  }
  const section = {
    'vivariums/archived': t('vivariums.archived_title'),
    'vivariums/create': t('vivariums.create'),
  }[page.component]
  if (section) return [home, { label: section }]
  if (page.component === 'profile/edit') return [{ label: t('profile.title') }]
  if (page.component === 'vivariums/index') return [{ label: home.label }]
  if (page.component === 'agenda/index') return [{ label: t('navigation.agenda') }]
  return []
})
</script>

<template>
  <IsolatedLayout v-if="!page.props.user">
    <slot />
  </IsolatedLayout>
  <SidebarProvider v-else :default-open="page.props.sidebarOpen">
    <!-- Default document title ("AquaTracking"), replaced by a page's own <Head> -->
    <Head title="" />
    <AppSidebar :vivarium="vivarium" />
    <SidebarInset>
      <header
        class="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80"
      >
        <SidebarToggle />
        <Separator
          v-if="breadcrumb.length > 0"
          orientation="vertical"
          class="mr-2 data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center"
        />
        <Breadcrumb :aria-label="t('navigation.breadcrumb')" class="min-w-0">
          <BreadcrumbList class="flex-nowrap">
            <template v-for="(crumb, index) in breadcrumb" :key="index">
              <BreadcrumbSeparator v-if="index > 0" />
              <BreadcrumbItem class="min-w-0">
                <BreadcrumbLink v-if="crumb.href" as-child>
                  <Link :href="crumb.href">{{ crumb.label }}</Link>
                </BreadcrumbLink>
                <BreadcrumbPage v-else class="truncate">{{ crumb.label }}</BreadcrumbPage>
              </BreadcrumbItem>
            </template>
          </BreadcrumbList>
        </Breadcrumb>
      </header>
      <main class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-8">
        <Alert v-if="vivarium?.isArchived">
          <AlertDescription class="flex flex-wrap items-center justify-between gap-3">
            <span>{{ t('vivariums.archived_banner') }}</span>
            <Form v-if="vivarium.isOwner" route="vivariums.unarchive" :params="{ id: vivarium.id }">
              <Button type="submit" size="sm">{{ t('vivariums.unarchive') }}</Button>
            </Form>
          </AlertDescription>
        </Alert>
        <slot />
      </main>
    </SidebarInset>
    <FlashNotification />
  </SidebarProvider>
</template>
