import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type { Assert } from '@japa/assert'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import type User from '#models/user'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import {
  coveringBox,
  defaultFrame,
  isDefaultFrame,
  photoBox,
  shownFrame,
  type Box,
  type Frame,
} from '#helpers/framing'
import { FRAMING, storeCover } from '#tests/helpers/photos'
import { renderedButtons, renderedPage, textOf } from '#tests/helpers/responses'

/** Between the glass panes of a miniature, in its drawing of 36 × 36. */
const MINI = { left: 3, top: 5, width: 30, height: 26 }

async function pageOf(client: ApiClient, user: User, url: string) {
  const response = await client.get(url).loginAs(user)
  response.assertStatus(200)
  return response
}

/**
 * HTML of the server from the first element with an attribute.
 */
function from(html: string, attribute: string) {
  const start = html.indexOf(attribute)
  if (start === -1) throw new Error(`No element "${attribute}" in the page`)
  return html.slice(start)
}

function shapeOf(html: string) {
  return Number(html.match(/--tank-shape:\s*([\d.]+)/)?.[1])
}

/**
 * Texts of the drawing of the dimensions, and the shape of its front face.
 */
function sketchOf(response: ApiResponse) {
  const [svg] = from(renderedPage(response), 'data-dimensions-sketch').split('</svg>')
  const front = svg.match(/<rect[^>]* data-front[^>]*>/)![0]
  const size = (name: string) => Number(front.match(new RegExp(`\\s${name}="([\\d.]+)"`))?.[1])
  return { text: textOf(`<svg ${svg}`), shape: size('width') / size('height') }
}

/**
 * Tag of the first photo or drawing in a piece of HTML.
 */
function pictureOf(html: string) {
  return html.match(/<img[^>]*>/)![0]
}

/**
 * Where a framed photo is placed, in % of the tank.
 */
function placementOf(picture: string): Box {
  const value = (name: string) =>
    Number(picture.match(new RegExp(`[";\\s]${name}:\\s*(-?[\\d.]+)%`))?.[1])
  return {
    left: value('left'),
    top: value('top'),
    width: value('width'),
    height: value('height'),
  }
}

/**
 * Tag and place of the photo of the first miniature of a page.
 */
function miniatureOf(html: string) {
  const image = from(html, 'data-mini').match(/<image[^>]*>/)![0]
  const value = (name: string) => Number(image.match(new RegExp(`\\s${name}="(-?[\\d.]+)"`))?.[1])
  return {
    image,
    box: { left: value('x'), top: value('y'), width: value('width'), height: value('height') },
  }
}

function assertClose<T extends Box | Frame>(assert: Assert, actual: T, expected: T) {
  for (const [key, value] of Object.entries(expected)) {
    assert.closeTo(actual[key as keyof T] as number, value, 1e-6, key)
  }
}

test.group('Tank', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('TNK-2 the HTML of the server gives its shape to the tank, {$self}')
    .with(['with a photo', 'with a drawing'])
    .run(async ({ client, assert }, picture) => {
      const user = await UserFactory.create()
      const tank = { userId: user.id, lengthCm: 30, heightCm: 40 }
      const withPhoto = picture === 'with a photo'
      const vivarium = await VivariumFactory.merge(tank).create()
      const archived = await VivariumFactory.merge({
        ...tank,
        archivedAt: DateTime.now(),
      }).create()
      if (withPhoto) {
        await storeCover(vivarium)
        await storeCover(archived)
      }

      for (const url of ['/', '/vivariums/archived', `/vivariums/${vivarium.id}`]) {
        const html = from(renderedPage(await pageOf(client, user, url)), 'data-tank')
        assert.equal(shapeOf(html), 0.75, url)
        assert.include(html, 'aspect-(--tank-shape)', url)
        assert.equal(pictureOf(html).includes('/photos/'), withPhoto, url)
      }
    })

  test('TNK-4 the forms explain the dimensions to the screen readers too, in {locale}')
    .with([
      {
        locale: 'fr' as const,
        hint: 'La longueur et la hauteur sont celles de la face avant, la largeur est la profondeur.',
      },
      {
        locale: 'en' as const,
        hint: 'The length and the height are those of the front, the width is the depth.',
      },
    ])
    .run(async ({ client, assert }, { locale, hint }) => {
      const user = await UserFactory.merge({ locale }).create()
      const vivarium = await VivariumFactory.merge({ userId: user.id }).create()

      for (const url of ['/vivariums/create', `/vivariums/${vivarium.id}/edit`]) {
        const html = renderedPage(await pageOf(client, user, url))
        const id = html.match(/<fieldset[^>]* aria-describedby="([^"]+)"/)?.[1]
        const [, help] = html.match(new RegExp(`(<p[^>]* id="${id}"[^>]*>.*?)</p>`, 's'))!
        assert.equal(textOf(help), hint, url)
      }
    })

  test('TNK-23 the forms draw the dimensions of the tank, in {locale}')
    .with([
      {
        locale: 'fr' as const,
        empty: 'Face avant Longueur Largeur Hauteur',
        filled: 'Face avant Longueur 80 cm Largeur 40 cm Hauteur 25 cm',
      },
      {
        locale: 'en' as const,
        empty: 'Front Length Width Height',
        filled: 'Front Length 80 cm Width 40 cm Height 25 cm',
      },
    ])
    .run(async ({ client, assert }, { locale, empty, filled }) => {
      const user = await UserFactory.merge({ locale }).create()
      const size = { lengthCm: 80, widthCm: 40, heightCm: 25 }
      const vivarium = await VivariumFactory.merge({ userId: user.id, ...size }).create()

      const creation = sketchOf(await pageOf(client, user, '/vivariums/create'))
      assert.equal(creation.text, empty)
      assert.closeTo(creation.shape, 2.25, 0.001)

      const edition = sketchOf(await pageOf(client, user, `/vivariums/${vivarium.id}/edit`))
      assert.equal(edition.text, filled)
      assert.closeTo(edition.shape, 3.2, 0.001)
    })

  test('TNK-24 the front face of the drawing has the shape of the tank for {lengthCm} × {heightCm}')
    .with([
      { lengthCm: 40, heightCm: 40, shape: 1 },
      { lengthCm: 1000, heightCm: 10, shape: 3.3 },
      { lengthCm: 10, heightCm: 1000, shape: 0.6 },
      { lengthCm: 80, heightCm: null, shape: 2.25 },
      { lengthCm: null, heightCm: 80, shape: 2.25 },
    ])
    .run(async ({ client, assert }, { lengthCm, heightCm, shape }) => {
      const user = await UserFactory.create()

      for (const widthCm of [null, 1, 1000]) {
        const size = { lengthCm, widthCm, heightCm }
        const vivarium = await VivariumFactory.merge({ userId: user.id, ...size }).create()
        const response = await pageOf(client, user, `/vivariums/${vivarium.id}/edit`)
        assert.closeTo(sketchOf(response).shape, shape, 0.001, `width ${widthCm}`)
        assert.equal(vivarium.tankShape, shape)
      }
    })

  test('TNK-5 without a framing, the photo is at the bottom and centered in width', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()
    const cover = await storeCover(vivarium)

    for (const url of ['/', `/vivariums/${vivarium.id}`]) {
      const picture = pictureOf(from(renderedPage(await pageOf(client, user, url)), 'data-tank'))
      assert.include(picture, `/photos/${cover.id}/image`, url)
      // "object-bottom" is centered in width
      assert.match(picture, /inset-0 size-full object-cover object-bottom/, url)
      assert.notMatch(picture, /style="[^"]/, url)
    }
  })

  test('TNK-6 the HTML of the server places the framed photo in the tank', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({
      userId: user.id,
      lengthCm: 60,
      heightCm: 30,
    }).create()
    await storeCover(vivarium, FRAMING)

    // The frame is 2/3 of the photo wide and half of it high, from 1/15 and 0.35
    for (const url of ['/', `/vivariums/${vivarium.id}`]) {
      const picture = pictureOf(from(renderedPage(await pageOf(client, user, url)), 'data-tank'))
      assert.notInclude(picture, 'object-cover', url)
      assertClose(assert, placementOf(picture), { left: -10, top: -70, width: 150, height: 200 })
    }
  })

  test('TNK-7 after a change of shape, the tank shows the new frame and the framing is kept', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({
      userId: user.id,
      lengthCm: 60,
      heightCm: 30,
    }).create()
    const cover = await storeCover(vivarium, FRAMING)

    const response = await client
      .put(`/vivariums/${vivarium.id}`)
      .withInertia()
      .header('referer', `/vivariums/${vivarium.id}/edit`)
      .form({
        name: vivarium.name,
        description: '',
        waterType: 'fresh',
        startedOn: '2026-01-15',
        lengthCm: '40',
        widthCm: '',
        heightCm: '40',
        volumeLiters: '',
      })
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)
    response.assertStatus(303)

    const html = from(renderedPage(await pageOf(client, user, '/')), 'data-tank')
    assert.equal(shapeOf(html), 1)
    assertClose(assert, placementOf(pictureOf(html)), {
      left: -70,
      top: -70,
      width: 300,
      height: 200,
    })
    await cover.refresh()
    assert.containSubset(cover.serialize(), FRAMING)
  })

  test('TNK-9 the miniature shows the center of the tank, with or without a framing', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const tank = {
      userId: user.id,
      lengthCm: 60,
      heightCm: 30,
    }
    const [unframed, framed] = await VivariumFactory.merge(tank).createMany(2)
    await storeCover(unframed)
    await storeCover(framed, FRAMING)

    // The tank twice as wide as high covers the miniature: 52 × 26 from -8, 5
    const without = miniatureOf(
      renderedPage(await pageOf(client, user, `/vivariums/${unframed.id}`))
    )
    assert.include(without.image, 'xMidYMax slice')
    assertClose(assert, without.box, { left: -8, top: 5, width: 52, height: 26 })

    const withFraming = miniatureOf(
      renderedPage(await pageOf(client, user, `/vivariums/${framed.id}`))
    )
    assert.include(withFraming.image, 'preserveAspectRatio="none"')
    assertClose(assert, withFraming.box, { left: -13.2, top: -13.2, width: 78, height: 52 })
  })

  test('TNK-21 the settings show the framed photo at the shape of the tank, and frame it', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({
      userId: user.id,
      lengthCm: 60,
      heightCm: 30,
    }).create()
    await storeCover(vivarium, FRAMING)

    const response = await pageOf(client, user, `/vivariums/${vivarium.id}/edit`)
    const html = from(renderedPage(response), 'data-cover')
    assert.include(renderedButtons(response), 'Adjust framing')
    assert.include(renderedPage(response), '--tank-shape:2')
    assertClose(assert, placementOf(pictureOf(html)), {
      left: -10,
      top: -70,
      width: 150,
      height: 200,
    })
  })

  test('TNK-21 the settings have nothing to frame without a photo', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const vivarium = await VivariumFactory.merge({ userId: user.id }).create()

    const response = await pageOf(client, user, `/vivariums/${vivarium.id}/edit`)
    assert.notInclude(renderedButtons(response), 'Adjust framing')
    assert.include(pictureOf(from(renderedPage(response), 'data-cover')), '.svg')
  })
})

test.group('Shown frame', () => {
  test('TNK-5 the default frame is the largest one, at the bottom and centered: {title}')
    .with([
      { title: 'tank wider than the photo', shape: 3, frame: [0.5, 0.75, 1, 0.5] },
      { title: 'tank higher than the photo', shape: 0.6, frame: [0.5, 0.5, 0.4, 1] },
    ])
    .run(({ assert }, { shape, frame: [x, y, width, height] }) => {
      const frame = defaultFrame(shape, 1.5)
      assertClose(assert, frame, { x, y, width, height })
      assert.isTrue(isDefaultFrame(frame, shape, 1.5))
      assert.isFalse(isDefaultFrame({ ...frame, height: height * 0.99 }, shape, 1.5))
    })

  test('TNK-6 the frame has the shape of the tank, the center and the height saved', ({
    assert,
  }) => {
    const frame = shownFrame({ x: 0.4, y: 0.6, height: 0.5 }, 2, 1.5)
    assertClose(assert, frame, { x: 0.4, y: 0.6, width: 2 / 3, height: 0.5 })
  })

  test('TNK-7 after a change of shape, {title}')
    .with([
      {
        title: 'the center and the height are kept',
        framing: { x: 0.4, y: 0.6, height: 0.5 },
        shape: 1,
        frame: { x: 0.4, y: 0.6, width: 1 / 3, height: 0.5 },
      },
      {
        title: 'a frame too wide for the photo is reduced, then moved',
        framing: { x: 0.4, y: 0.6, height: 0.9 },
        shape: 3,
        frame: { x: 0.5, y: 0.6, width: 1, height: 0.5 },
      },
      {
        title: 'a small frame near an edge is moved, not reduced',
        framing: { x: 0.9, y: 0.5, height: 0.3 },
        shape: 2,
        frame: { x: 0.8, y: 0.5, width: 0.4, height: 0.3 },
      },
      {
        title: 'a frame at the maximum zoom grows to the new minimum',
        framing: { x: 0.5, y: 0.5, height: 1 / 12 },
        shape: 1,
        frame: { x: 0.5, y: 0.5, width: 1 / 9, height: 1 / 6 },
      },
    ])
    .run(({ assert }, { framing, shape, frame }) => {
      assertClose(assert, shownFrame(framing, shape, 1.5), frame)
    })

  test('TNK-8 values out of the photo or of the zoom are brought back: {title}')
    .with([
      {
        title: 'too large, in a corner',
        framing: { x: 1, y: 0, height: 1 },
        frame: { x: 0.5, y: 0.375, width: 1, height: 0.75 },
      },
      {
        title: 'too small, in the opposite corner',
        framing: { x: 0, y: 1, height: 0.01 },
        frame: { x: 1 / 12, y: 0.9375, width: 1 / 6, height: 0.125 },
      },
    ])
    .run(({ assert }, { framing, frame }) => {
      assertClose(assert, shownFrame(framing, 2, 1.5), frame)
    })

  test('TNK-9 the miniature cuts the center of the frame, for a tank {title}')
    .with([
      {
        title: 'wider than it',
        shape: 2,
        tank: { left: -8, top: 5, width: 52, height: 26 },
        // A frame of half of the photo, in its center
        photo: { left: -34, top: -8, width: 104, height: 52 },
      },
      {
        title: 'higher than it',
        shape: 0.6,
        tank: { left: 3, top: -7, width: 30, height: 50 },
        photo: { left: -12, top: -32, width: 60, height: 100 },
      },
    ])
    .run(({ assert }, { shape, tank, photo }) => {
      const box = coveringBox(shape, MINI)
      assertClose(assert, box, tank)
      assertClose(assert, photoBox({ x: 0.5, y: 0.5, width: 0.5, height: 0.5 }, box), photo)
    })
})
