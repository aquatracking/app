import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type User from '#models/user'
import type { ApiClient } from '@japa/api-client'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { memberOf } from '#tests/helpers/activity'
import { vivariumWithLog } from '#tests/helpers/log'
import { storePlanned } from '#tests/helpers/routine'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { storeInhabitant } from '#tests/helpers/population'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { sectionRoute, settingsTabs, switchRoute } from '#helpers/navigation'

const SECTIONS = ['Dashboard', 'To do', 'Activity', 'Population', 'Photos', 'Settings']

/**
 * Pages of a vivarium, by the section they belong to.
 */
const PAGES: [path: string, section: string][] = [
  ['', 'Dashboard'],
  ['/charts/ph', 'Dashboard'],
  ['/todo', 'To do'],
  ['/activity', 'Activity'],
  ['/population', 'Population'],
  ['/population/:inhabitant', 'Population'],
  ['/photos', 'Photos'],
  ['/edit', 'Settings'],
  ['/tracked-measures', 'Settings'],
  ['/devices', 'Settings'],
  ['/members', 'Settings'],
]
/**
 * Sections that are an entry of the bottom bar; the others are in "More".
 */
const IN_BAR = new Map([
  ['Dashboard', 'Tank'],
  ['To do', 'To do'],
  ['Activity', 'Activity'],
])
const OUTSIDE = [
  '/',
  '/agenda',
  '/vivariums/archived',
  '/vivariums/create',
  '/profile',
  '/admin/users',
  '/admin/invitations',
]

/**
 * A vivarium with a chart and an inhabitant, and nothing due.
 */
async function vivariumToBrowse() {
  const { user, vivarium } = await vivariumTracking(['ph'])
  await storeMeasures(vivarium, DateTime.utc().toISO(), { ph: 7 })
  const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
  const urlOf = (path: string) =>
    `/vivariums/${vivarium.id}${path.replace(':inhabitant', inhabitant.id)}`
  return { user, vivarium, urlOf }
}

async function htmlOf(client: ApiClient, user: User, url: string) {
  const response = await client.get(url).loginAs(user)
  response.assertStatus(200)
  return renderedPage(response)
}

/**
 * Links of a piece of HTML: label, address, and whether it is the page.
 */
function linksOf(html: string) {
  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attributes, label]) => ({
    label: textOf(label),
    href: attributes.match(/\shref="([^"]*)"/)?.[1],
    current: /\saria-current="page"/.test(attributes),
  }))
}

/**
 * The navigation of the sidebar, the bottom bar and the tabs that are
 * links, in the HTML of a page. Null when the page does not have it.
 */
const sidebarOf = (html: string) =>
  linksOf(html.slice(html.indexOf('data-slot="sidebar"'), html.search(/data-top-bar|<main/)))
const navOf = (html: string, marker: string) =>
  html.match(new RegExp(`<nav[^>]*\\s${marker}[^>]*>([\\s\\S]*?)</nav>`))?.[1] ?? null

const labels = (links: { label: string }[]) => links.map(({ label }) => label)
const current = (links: { label: string; current: boolean }[]) =>
  labels(links.filter((link) => link.current))

test.group('Navigation: pages', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('UIX-4 every page of a vivarium has Home, Agenda and the six sections in its sidebar, in order, with the section of the page active', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, urlOf } = await vivariumToBrowse()

    for (const [path, section] of PAGES) {
      const links = sidebarOf(await htmlOf(client, user, urlOf(path)))
      assert.deepEqual(labels(links), ['Home', 'Agenda', ...SECTIONS], path)
      assert.deepEqual(current(links), [section], path)
      assert.deepEqual(
        links.map(({ href }) => href),
        [
          '/',
          '/agenda',
          ...['', '/todo', '/activity', '/population', '/photos', '/edit'].map(
            (target) => `/vivariums/${vivarium.id}${target}`
          ),
        ],
        path
      )
    }
  })

  test('UIX-5 every page of a vivarium has the bottom bar, no page outside a vivarium has it', async ({
    client,
    assert,
  }) => {
    const { user, urlOf } = await vivariumToBrowse()
    const admin = await UserFactory.merge({ isAdmin: true }).create()

    for (const [path, section] of PAGES) {
      const bar = navOf(await htmlOf(client, user, urlOf(path)), 'data-bottom-bar')
      assert.isNotNull(bar, path)
      assert.equal(textOf(bar!), 'Tank To do Add Activity More', path)
      const entry = IN_BAR.get(section)
      assert.deepEqual(current(linksOf(bar!)), entry ? [entry] : [], path)
      /**
       * "More" is active on what it holds: it is a button, not the page.
       */
      assert.equal(/aria-current="true"/.test(bar!), !entry, path)
    }
    for (const url of OUTSIDE) {
      const html = await htmlOf(client, admin, url)
      assert.notInclude(html, 'data-bottom-bar', url)
      assert.notInclude(html, 'data-top-bar', url)
    }
  })

  test('UIX-5 outside a vivarium, the pages have a link to the home page beside their title, and those of the administration their two tabs', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.merge({ isAdmin: true }).create()

    for (const url of OUTSIDE) {
      const html = await htmlOf(client, admin, url)
      assert.equal(html.includes('data-home'), url !== '/', url)
      const tabs = navOf(html, 'data-link-tabs')
      if (!url.startsWith('/admin')) {
        assert.isNull(tabs, url)
        continue
      }
      assert.deepEqual(
        linksOf(tabs!).map(({ href, current: active }) => ({ href, active })),
        [
          { href: '/admin/users', active: url === '/admin/users' },
          { href: '/admin/invitations', active: url === '/admin/invitations' },
        ]
      )
    }
  })

  test('UIX-6 the settings have the four tabs for the owner, from General, and only the devices and the sharing for a member or once archived', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, urlOf } = await vivariumToBrowse()
    const member = await memberOf(vivarium)
    const settings = async (viewer: User, path: string) => {
      const html = await htmlOf(client, viewer, urlOf(path))
      const tabs = linksOf(navOf(html, 'data-link-tabs')!)
      return {
        entry: sidebarOf(html).at(-1)?.href,
        tabs: labels(tabs),
        current: current(tabs),
      }
    }
    const owned = ['General', 'Parameters', 'Sensors', 'Sharing']
    const shared = ['Sensors', 'Sharing']

    for (const [index, path] of ['/edit', '/tracked-measures', '/devices', '/members'].entries()) {
      assert.deepEqual(await settings(user, path), {
        entry: urlOf('/edit'),
        tabs: owned,
        current: [owned[index]],
      })
    }
    const limited = async (viewer: User) => {
      for (const [index, path] of ['/devices', '/members'].entries()) {
        assert.deepEqual(await settings(viewer, path), {
          entry: urlOf('/devices'),
          tabs: shared,
          current: [shared[index]],
        })
      }
    }
    await limited(member)
    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    await limited(user)
    await limited(member)
  })

  test('UIX-7 "Add" is in the bottom bar of every page and in the headers of those that show what it creates, and nowhere on an archived vivarium', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, urlOf } = await vivariumToBrowse()
    const addsOf = async (path: string) => {
      const html = await htmlOf(client, user, urlOf(path))
      const count = (piece: string) => (piece.match(/\sdata-add(?=[\s=>])/g) ?? []).length
      const headers = html.match(/<header[\s\S]*?<\/header>/g) ?? []
      return { header: count(headers.join('')), bar: count(navOf(html, 'data-bottom-bar')!) }
    }
    const withHeader = ['', '/charts/ph', '/todo', '/activity']

    for (const [path] of PAGES) {
      const header = withHeader.includes(path) ? 1 : 0
      assert.deepEqual(await addsOf(path), { header, bar: 1 }, path)
    }
    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    for (const [path] of PAGES.filter(([page]) => page !== '/edit')) {
      assert.deepEqual(await addsOf(path), { header: 0, bar: 0 }, path)
    }
  })

  test('UIX-9 the number due is on "To do", in the sidebar and in the bottom bar, and on "Agenda" outside a vivarium, and nothing is shown at zero', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const dashboard = () => htmlOf(client, user, `/vivariums/${vivarium.id}`)
    const idle = await dashboard()
    assert.deepEqual(labels(sidebarOf(idle)), ['Home', 'Agenda', ...SECTIONS])
    assert.equal(textOf(navOf(idle, 'data-bottom-bar')!), 'Tank To do Add Activity More')

    await storePlanned(vivarium, { category: 'pruning' }, '2020-01-01')
    await storePlanned(vivarium, { category: 'pruning' }, '2020-01-02')
    const due = await dashboard()
    const inVivarium = labels(sidebarOf(due))
    assert.equal(inVivarium[1], 'Agenda')
    assert.equal(inVivarium[3], 'To do , 2 items due')
    assert.equal(
      textOf(navOf(due, 'data-bottom-bar')!),
      'Tank 2 To do , 2 items due Add Activity More'
    )
    const profile = sidebarOf(await htmlOf(client, user, '/profile'))
    assert.deepEqual(labels(profile), ['Home', 'Agenda , 2 items due'])
  })

  test('every page has one single h1, archived vivarium included, and the navigations have distinct names', async ({
    client,
    assert,
  }) => {
    const { user, vivarium, urlOf } = await vivariumToBrowse()
    await user.merge({ isAdmin: true }).save()
    const urls = [...PAGES.map(([path]) => urlOf(path)), ...OUTSIDE]
    const check = async (url: string) => {
      const html = await htmlOf(client, user, url)
      assert.lengthOf(html.match(/<h1\b/g) ?? [], 1, url)
      /**
       * The sidebar is only shown on desktop; what has "md:hidden", only
       * on mobile.
       */
      const namesOf = (piece: string, shown = (_attributes: string) => true) =>
        [...piece.matchAll(/<nav\b([^>]*)>/g)]
          .filter(([, attributes]) => shown(attributes))
          .map(([, attributes]) => attributes.match(/\saria-label="([^"]+)"/)?.[1] ?? 'no name')
      const desktop = namesOf(html, (attributes) => !attributes.includes('md:hidden'))
      const mobile = namesOf(html.slice(html.search(/data-top-bar|<main/)))
      for (const names of [desktop, mobile]) {
        assert.notInclude(names, 'no name', url)
        assert.deepEqual(names, [...new Set(names)], url)
      }
    }

    for (const url of urls) await check(url)
    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    await check(urlOf(''))
    await check(urlOf('/devices'))
  })
})

test.group('Navigation: rule of the selector', () => {
  const OWNED = {
    isOwner: true,
    isArchived: false,
  }
  const SHARED = { ...OWNED, isOwner: false }

  test(
    'UIX-11 another vivarium opens on the section of the page: {0} leads to {1}, or {2} for a member'
  )
    .with([
      ['vivariums/show', 'vivariums.show', 'vivariums.show'],
      ['charts/show', 'vivariums.show', 'vivariums.show'],
      ['todo/index', 'todo.index', 'todo.index'],
      ['activity/index', 'activity.index', 'activity.index'],
      ['inhabitants/index', 'inhabitants.index', 'inhabitants.index'],
      ['inhabitants/show', 'inhabitants.index', 'inhabitants.index'],
      ['photos/index', 'photos.index', 'photos.index'],
      ['vivariums/edit', 'vivariums.edit', 'devices.index'],
      ['tracked_measures/index', 'tracked_measures.index', 'devices.index'],
      ['devices/index', 'devices.index', 'devices.index'],
      ['vivarium_members/index', 'vivarium_members.index', 'vivarium_members.index'],
      ['agenda/index', 'vivariums.show', 'vivariums.show'],
      ['profile/edit', 'vivariums.show', 'vivariums.show'],
    ])
    .run(({ assert }, [component, owned, shared]) => {
      assert.equal(switchRoute(component, OWNED), owned)
      assert.equal(switchRoute(component, SHARED), shared)
    })

  test('UIX-6 the settings entry opens the first tab the user can open', ({ assert }) => {
    assert.deepEqual(settingsTabs(OWNED), ['general', 'tracked_measures', 'devices', 'members'])
    assert.equal(sectionRoute('settings', OWNED), 'vivariums.edit')
    for (const viewed of [SHARED, { ...OWNED, isArchived: true }]) {
      assert.deepEqual(settingsTabs(viewed), ['devices', 'members'])
      assert.equal(sectionRoute('settings', viewed), 'devices.index')
      assert.equal(sectionRoute('settings', viewed, 'members'), 'vivarium_members.index')
    }
  })
})
