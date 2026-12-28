/**
 * The tabs of the settings of a vivarium, each a page
 * (docs/features/19-interface-redesign.md, "Navigation"), under the name
 * "from=settings" designates them by.
 */
export const SETTINGS_ROUTES = {
  general: 'vivariums.edit',
  tracked_measures: 'tracked_measures.index',
  devices: 'devices.index',
  members: 'vivarium_members.index',
} as const
export type SettingsTab = keyof typeof SETTINGS_ROUTES

/**
 * The sections of a vivarium, in the order of the navigation.
 */
export const SECTIONS = [
  'dashboard',
  'todo',
  'activity',
  'population',
  'photos',
  'settings',
] as const
export type Section = (typeof SECTIONS)[number]

const SECTION_ROUTES = {
  dashboard: 'vivariums.show',
  todo: 'todo.index',
  activity: 'activity.index',
  population: 'inhabitants.index',
  photos: 'photos.index',
} as const

const SETTINGS_PAGES: Record<string, SettingsTab> = {
  'vivariums/edit': 'general',
  'tracked_measures/index': 'tracked_measures',
  'devices/index': 'devices',
  'vivarium_members/index': 'members',
}

const SECTION_PAGES: Record<string, Section> = {
  'vivariums/show': 'dashboard',
  'charts/show': 'dashboard',
  'todo/index': 'todo',
  'activity/index': 'activity',
  'inhabitants/index': 'population',
  'inhabitants/show': 'population',
  'photos/index': 'photos',
}

interface Viewed {
  isOwner: boolean
  isArchived: boolean
}

/**
 * The settings the user can open: a member, and the owner of an archived
 * vivarium, only have the devices and the sharing.
 */
export function settingsTabs({ isOwner, isArchived }: Viewed): SettingsTab[] {
  return isOwner && !isArchived
    ? ['general', 'tracked_measures', 'devices', 'members']
    : ['devices', 'members']
}

/**
 * The tab of the settings a page is, null for another page.
 */
export function settingsTabOf(component: string): SettingsTab | null {
  return SETTINGS_PAGES[component] ?? null
}

/**
 * The section a page of a vivarium belongs to, null outside a vivarium:
 * a chart is part of the dashboard, an inhabitant of the population.
 */
export function sectionOf(component: string): Section | null {
  return settingsTabOf(component) ? 'settings' : (SECTION_PAGES[component] ?? null)
}

/**
 * The route of a section of a vivarium. The settings open on the tab
 * asked for, or on the first one the user can open.
 */
export function sectionRoute(section: Section, viewed: Viewed, tab: SettingsTab | null = null) {
  if (section !== 'settings') return SECTION_ROUTES[section]
  const tabs = settingsTabs(viewed)
  return SETTINGS_ROUTES[tab && tabs.includes(tab) ? tab : tabs[0]]
}

/**
 * The route the selector opens on another vivarium: the section of the
 * page, its dashboard outside a vivarium.
 */
export function switchRoute(
  component: string,
  vivarium: { isOwner: boolean; isArchived?: boolean }
) {
  return sectionRoute(
    sectionOf(component) ?? 'dashboard',
    { isOwner: vivarium.isOwner, isArchived: vivarium.isArchived ?? false },
    settingsTabOf(component)
  )
}
