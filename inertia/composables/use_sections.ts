import type { Component } from 'vue'
import {
  History,
  Images,
  House,
  CalendarDays,
  LayoutDashboard,
  Settings,
  Shrimp,
  SquareCheckBig,
} from '@lucide/vue'
import type { Data } from '@generated/data'
import { urlFor } from '~/client'
import { useI18n } from '~/composables/use_i18n'
import { SECTIONS, sectionRoute, type Section } from '#helpers/navigation'

const ICONS: Record<Section, Component> = {
  dashboard: LayoutDashboard,
  todo: SquareCheckBig,
  activity: History,
  population: Shrimp,
  photos: Images,
  settings: Settings,
}

export interface NavigationItem {
  label: string
  icon: Component
  href: string
}

/**
 * The entries of the navigation (docs/ui.md, "Ossature"), shared by the
 * sidebar, the bottom bar and its "More" sheet.
 */
export function useSections() {
  const { t } = useI18n()

  function sectionLabel(section: Section) {
    if (section === 'activity') return t('activity.title')
    if (section === 'population') return t('population.title')
    if (section === 'photos') return t('photos.title')
    return t(`navigation.sections.${section}`)
  }

  function sectionItems(vivarium: Data.Vivarium.Variants['forViewer']) {
    return Object.fromEntries(
      SECTIONS.map((section) => [
        section,
        {
          label: sectionLabel(section),
          icon: ICONS[section],
          href: urlFor(sectionRoute(section, vivarium), { id: vivarium.id }),
        },
      ])
    ) as Record<Section, NavigationItem>
  }

  function globalItems(): Record<'home' | 'agenda', NavigationItem> {
    return {
      home: { label: t('navigation.home'), icon: House, href: urlFor('vivariums.index') },
      agenda: { label: t('navigation.agenda'), icon: CalendarDays, href: urlFor('agenda.index') },
    }
  }

  return { sectionItems, globalItems }
}
