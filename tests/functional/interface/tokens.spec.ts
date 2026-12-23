import { test } from '@japa/runner'
import { glob, readFile } from 'node:fs/promises'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'

const STYLESHEET = 'inertia/css/app.css'

/**
 * Value of a token in the light theme, then in the dark one, which only
 * redefines the tokens that do not follow another one.
 */
function tokenValues(css: string, token: string): [string | undefined, string | undefined] {
  const [light, dark] = css
    .slice(css.indexOf(':root {'))
    .split('@media (prefers-color-scheme: dark)')
    .map((theme) => theme.match(new RegExp(`\\s--${token}: ([^;]+);`))?.[1])
  return [light, dark ?? light]
}

test.group('Design tokens', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('UIX-1 no file of the interface uses a removed token', async ({ assert }) => {
    const users: string[] = []
    let files = 0
    for await (const file of glob('{inertia,resources/views}/**/*.{vue,ts,css,edge}')) {
      files++
      if (/\bchart-[2-5]\b/.test(await readFile(file, 'utf8'))) users.push(file)
    }

    assert.isAbove(files, 0)
    assert.deepEqual(users, [])
  })

  test('UIX-1 "on target" has the colour of the secondary text in both themes', async ({
    assert,
  }) => {
    const css = await readFile(STYLESHEET, 'utf8')

    assert.deepEqual(tokenValues(css, 'status-on-target'), [
      'var(--muted-foreground)',
      'var(--muted-foreground)',
    ])
    const [light, dark] = tokenValues(css, 'muted-foreground')
    assert.match(light ?? '', /^oklch\(/)
    assert.match(dark ?? '', /^oklch\(/)
    assert.notEqual(light, dark)
  })

  test('UIX-2 the font is a file of the instance', async ({ assert }) => {
    const css = await readFile(STYLESHEET, 'utf8')
    const [, family] = css.match(/--font-sans: '([^']+)'/) ?? []
    const [, fontPackage] = css.match(/@import '(@fontsource[^']+)'/) ?? []
    const fontCss = await readFile(`node_modules/${fontPackage}/index.css`, 'utf8')

    assert.include(fontCss, `font-family: '${family}'`)
    for (const [, url] of fontCss.matchAll(/url\(([^)]+)\)/g)) {
      assert.match(url, /^\.\/files\/[\w-]+\.woff2$/)
    }
    assert.notMatch(css, /https?:|\/\//)
  })

  test('UIX-2 a page loads nothing from another domain', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()

    const pages = [
      await client.get('/login'),
      await client.get('/offline'),
      await client.get('/').loginAs(user),
      await client.get(`/vivariums/${vivarium.id}`).loginAs(user),
    ]

    for (const response of pages) {
      response.assertStatus(200)
      const tags = response.text().match(/<(?:link|script|img|source|iframe)\b[^>]*>/gi) ?? []
      for (const tag of tags) {
        const url = tag.match(/\s(?:href|src|srcset)="([^"]*)"/)?.[1] ?? ''
        assert.notMatch(url, /^(?:https?:)?\/\//, tag)
      }
    }
  })
})
