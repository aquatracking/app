import { test } from '@japa/runner'
import type User from '#models/user'
import testUtils from '@adonisjs/core/services/test_utils'
import { memberOf } from '#tests/helpers/activity'
import { daysAgo } from '#tests/helpers/dates'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { renderedPage, selectedOptions, textOf } from '#tests/helpers/responses'

/**
 * Links of the row of tabs of a page rendered by the server (SSR).
 */
function tabsOf(html: string) {
  const [, nav] = html.match(/<nav[^>]*\sdata-link-tabs[^>]*>([\s\S]*?)<\/nav>/)!
  return [...nav.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attributes, content]) => ({
    /**
     * What a screen reader says: without what is hidden from it.
     */
    name: textOf(content.replace(/<span aria-hidden="true">.*?<\/span>/g, '')),
    href: attributes.match(/\shref="([^"]*)"/)![1],
    current: /\saria-current="page"/.test(attributes),
  }))
}

test.group('Charts and settings: pages', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('UIX-36 the page of a chart has one title, the name of the parameter, and the list of the parameters with this one selected', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    await storeMeasures(vivarium, daysAgo(2), { temperature: 25 })

    const response = await client
      .get(`/vivariums/${vivarium.id}/charts/temperature?range=7d`)
      .loginAs(user)
    response.assertStatus(200)
    const html = renderedPage(response)
    const titles = [...html.matchAll(/<h1([^>]*)>([\s\S]*?)<\/h1>/g)]
    assert.deepEqual(
      titles.map(([, , title]) => textOf(title)),
      ['Temperature']
    )
    /**
     * The list stands as the visible title.
     */
    assert.match(titles[0][1], /class="[^"]*(?<!:)\bsr-only\b/)
    assert.deepEqual(selectedOptions(response, 'measure-type'), ['temperature'])
    const [select] = html.match(/<select[^>]*\sid="measure-type"[^>]*>/)!
    assert.include(select, 'aria-label="Parameter"')

    const ranges = tabsOf(html)
    assert.deepEqual(
      ranges.map(({ name }) => name),
      ['24 hours', '7 days', '30 days', '3 months', '6 months', '1 year', 'All']
    )
    assert.deepEqual(
      ranges.filter(({ current }) => current).map(({ href }) => href),
      [`/vivariums/${vivarium.id}/charts/temperature?range=7d`]
    )
  })

  test('UIX-36 without another parameter to choose, the title is visible and there is no list', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])

    const response = await client.get(`/vivariums/${vivarium.id}/charts/ph`).loginAs(user)
    response.assertStatus(200)
    const html = renderedPage(response)
    const titles = [...html.matchAll(/<h1([^>]*)>([\s\S]*?)<\/h1>/g)]
    assert.deepEqual(
      titles.map(([, , title]) => textOf(title)),
      ['pH']
    )
    assert.notInclude(titles[0][1], 'sr-only')
    assert.notInclude(html, 'id="measure-type"')
  })

  test('UIX-37 every tab of the settings is the current one on its page, and a member is refused on General and Parameters', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const member = await memberOf(vivarium)
    const urlOf = (path: string) => `/vivariums/${vivarium.id}${path}`

    const checkTabs = async (viewer: User, paths: string[]) => {
      for (const path of paths) {
        const response = await client.get(urlOf(path)).loginAs(viewer)
        response.assertStatus(200)
        const tabs = tabsOf(renderedPage(response))
        assert.deepEqual(
          tabs.map(({ href }) => href),
          paths.map(urlOf)
        )
        assert.deepEqual(
          tabs.filter(({ current }) => current).map(({ href }) => href),
          [urlOf(path)]
        )
      }
    }
    await checkTabs(user, ['/edit', '/tracked-measures', '/devices', '/members'])
    await checkTabs(member, ['/devices', '/members'])

    for (const path of ['/edit', '/tracked-measures']) {
      const response = await client
        .get(urlOf(path))
        .header('referer', urlOf(''))
        .loginAs(member)
        .redirects(0)
      response.assertStatus(302)
      assert.equal(response.header('location'), urlOf(''), path)
      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'Reserved to the owner of the tank.',
      })
    }
  })
})
