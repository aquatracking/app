import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { readdir, readFile } from 'node:fs/promises'
import { renderedPage, textOf } from '#tests/helpers/responses'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'

const COMPONENTS = 'inertia/components/ui'

/**
 * Folders of components/ui a component imports, directly or through the
 * other components it is made of.
 */
async function shownComponents(file: string, seen = new Set<string>()): Promise<Set<string>> {
  if (seen.has(file)) return new Set()
  seen.add(file)
  const shown = new Set<string>()
  const source = await readFile(file, 'utf8')
  for (const [, path] of source.matchAll(/from '~\/components\/([^']+)'/g)) {
    if (path.startsWith('ui/')) shown.add(path.slice(3))
    else if (path.endsWith('.vue')) {
      for (const component of await shownComponents(`inertia/components/${path}`, seen)) {
        shown.add(component)
      }
    }
  }
  return shown
}

test.group('Styleguide', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  // Without any account, every page leads to the first installation
  group.each.setup(async () => {
    await UserFactory.create()
  })

  test('UIX-3 the styleguide shows the components, without signing in', async ({
    client,
    assert,
  }) => {
    const page = await client.get('/dev/styleguide').withInertia()
    page.assertStatus(200)
    page.assertInertiaComponent('dev/styleguide')

    const response = await client.get('/dev/styleguide')
    response.assertStatus(200)
    const html = response.text()
    for (const slot of ['button', 'card', 'tabs-list', 'input', 'checkbox', 'badge', 'empty']) {
      assert.include(html, `data-slot="${slot}"`)
    }
    for (const state of ['on_target', 'watch', 'alert']) {
      assert.include(html, `data-status="${state}"`)
    }
    for (const state of ['due', 'stale']) {
      assert.include(html, `data-due-status="${state}"`)
    }
    for (const slot of ['input', 'input-group-control', 'native-select', 'textarea', 'checkbox']) {
      const fields = html.match(new RegExp(`<[a-z]+ [^>]*data-slot="${slot}"[^>]*>`, 'gi')) ?? []
      const has = (attribute: RegExp) => fields.some((field) => attribute.test(field))
      assert.isTrue(has(/ disabled(=""|>| )/), `${slot} disabled`)
      assert.isTrue(has(/ aria-invalid="true"/), `${slot} in error`)
    }
  })

  test('TNK-22 the styleguide shows the tank in its extreme shapes and a framed miniature', async ({
    client,
    assert,
  }) => {
    const html = renderedPage(await client.get('/dev/styleguide'))

    const [, afterShapes] = html.split('data-shapes')
    const [shapes, framed] = afterShapes.split('data-framed')
    assert.deepEqual(
      [...shapes.matchAll(/--tank-shape:([\d.]+)/g)].map(([, shape]) => Number(shape)),
      [0.6, 1, 2, 3.3, 2.25]
    )
    const [, mini] = framed.split('data-mini')
    assert.match(mini, /^[^>]*>.*?<image [^>]*preserveAspectRatio="none"/s)
  })

  test('TNK-25 the styleguide shows the drawing of the dimensions, empty, usual and at its limits', async ({
    client,
    assert,
  }) => {
    const html = renderedPage(await client.get('/dev/styleguide'))

    const sketches = html.split('data-dimensions-sketch').slice(1)
    const shown = sketches.map((sketch) => {
      const [svg] = sketch.split('</svg>')
      const front = svg.match(/<rect[^>]* data-front[^>]*>/)![0]
      const size = (name: string) => Number(front.match(new RegExp(`\\s${name}="([\\d.]+)"`))?.[1])
      return {
        active: svg.match(/data-active="(\w+)"/)?.[1],
        values: textOf(`<svg ${svg}`).match(/\d+(?= cm)/g),
        shape: Number((size('width') / size('height')).toFixed(3)),
      }
    })
    assert.deepEqual(shown, [
      { active: undefined, values: null, shape: 2.25 },
      { active: 'length', values: ['80', '40', '25'], shape: 3.2 },
      { active: 'width', values: ['1000', '10', '10'], shape: 3.3 },
      { active: 'height', values: ['10', '1000', '1000'], shape: 0.6 },
    ])
  })

  test('UIX-3 the styleguide does not exist in production', async ({ client, cleanup }) => {
    // An own property, over the getter of the class: deleting it restores the getter
    Object.defineProperty(app, 'inProduction', { value: true, configurable: true })
    cleanup(() => {
      Reflect.deleteProperty(app, 'inProduction')
    })

    const response = await client.get('/dev/styleguide').withInertia()
    response.assertStatus(404)
    response.assertInertiaComponent('errors/not_found')
  })

  test('UIX-3 every component of components/ui is shown in the styleguide', async ({ assert }) => {
    const shown = await shownComponents('inertia/pages/dev/styleguide.vue')
    const components = await readdir(COMPONENTS)
    const missing = components.filter((component) => !shown.has(component))
    assert.deepEqual(missing, [])
  })
})
