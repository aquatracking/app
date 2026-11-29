import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'
import testUtils from '@adonisjs/core/services/test_utils'
import { SetupService } from '#services/setup_service'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { textOf } from '#tests/helpers/responses'

type ManifestIcon = { src: string; sizes: string; type: string; purpose: string }

/**
 * Tags of the root layout that make the page installable.
 */
const LAYOUT_TAGS = [
  '<link rel="manifest" href="/manifest.webmanifest" />',
  '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />',
  '<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />',
  '<meta name="theme-color" content="#0a0a0a" media="(prefers-color-scheme: dark)" />',
]

/**
 * Value of a string constant of the service worker, as written by
 * `js.stringify` (a JSON string, slashes escaped).
 */
function constantOf(script: string, name: string): unknown {
  const literal = script.match(new RegExp(`^const ${name} = (".*")$`, 'm'))?.[1]
  return literal === undefined ? undefined : JSON.parse(literal)
}

/**
 * Without any user, the instance is being set up: every other page
 * redirects to the setup screen.
 */
test.group('Installable app', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => SetupService.forget())

  test('PWA-1 the manifest is served during the setup, with its fields and icons', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/manifest.webmanifest').redirects(0)

    response.assertStatus(200)
    assert.match(response.header('content-type') ?? '', /^application\/manifest\+json(;|$)/)
    const manifest = JSON.parse(response.text())
    assert.containsSubset(manifest, {
      name: 'AquaTracking',
      short_name: 'AquaTracking',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#ffffff',
      theme_color: '#ffffff',
    })
    assert.sameDeepMembers(
      manifest.icons.map(({ sizes, purpose }: ManifestIcon) => ({ sizes, purpose })),
      [
        { sizes: '192x192', purpose: 'any' },
        { sizes: '512x512', purpose: 'any' },
        { sizes: '512x512', purpose: 'maskable' },
      ]
    )

    const iconUrls = [
      ...manifest.icons.map(({ src }: ManifestIcon) => src),
      '/icons/apple-touch-icon.png',
    ]
    for (const url of iconUrls) {
      const icon = await client.get(url).redirects(0)
      icon.assertStatus(200)
      icon.assertHeader('content-type', 'image/png')
    }
  })

  test('PWA-2 the login page and the dashboard have the tags of the installable app', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()

    const login = await client.get('/login')
    const dashboard = await client.get(`/vivariums/${vivarium.id}`).loginAs(user)

    for (const response of [login, dashboard]) {
      response.assertStatus(200)
      for (const tag of LAYOUT_TAGS) {
        assert.include(response.text(), tag)
      }
    }
  })

  test('PWA-3 the service worker is served from the root during the setup, never cached, with a cache named after the version', async ({
    client,
    assert,
  }) => {
    const { version } = JSON.parse(await readFile('package.json', 'utf8'))

    const response = await client.get('/sw.js').redirects(0)

    response.assertStatus(200)
    response.assertHeader('content-type', 'text/javascript; charset=utf-8')
    response.assertHeader('cache-control', 'no-cache')
    assert.equal(constantOf(response.text(), 'CACHE'), `aquatracking-${version}`)
    assert.equal(constantOf(response.text(), 'OFFLINE_URL'), '/offline')
  })

  test('PWA-4 the offline page is served during the setup in the language of the browser', async ({
    client,
    assert,
  }) => {
    const french = await client.get('/offline').header('accept-language', 'fr-FR').redirects(0)
    const english = await client.get('/offline').header('accept-language', 'en-US').redirects(0)

    french.assertStatus(200)
    english.assertStatus(200)
    assert.include(textOf(french.text()), 'Pas de connexion')
    assert.include(textOf(english.text()), 'No connection')
    assert.notInclude(textOf(english.text()), 'Pas de connexion')
  })

  test('PWA-4 the offline page follows the language of the signed-in user', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'en' }).create()

    const response = await client
      .get('/offline')
      .header('accept-language', 'fr-FR')
      .loginAs(user)
      .redirects(0)

    response.assertStatus(200)
    assert.include(textOf(response.text()), 'No connection')
  })

  test('PWA-4 the offline page loads no other file', async ({ client, assert }) => {
    const response = await client.get('/offline').redirects(0)

    const html = response.text()
    assert.notMatch(html, /<script[^>]*\ssrc=/)
    assert.notMatch(html, /<link[^>]*rel="stylesheet"/)
    assert.notMatch(html, /<img\b/)
    assert.notMatch(html, /url\(/)
  })
})
