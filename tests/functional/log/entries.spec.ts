import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import LogEntry from '#models/log_entry'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { TrackedMeasureService } from '#services/tracked_measure_service'
import { fieldErrors } from '#tests/helpers/responses'
import { activityPage, activityProps, itemsOf, renderedEntries } from '#tests/helpers/activity'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { measuresOf, storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  entriesOf,
  logEntries,
  postEntry,
  reloadedProp,
  terrarium,
  vivariumWithLog,
} from '#tests/helpers/log'

const WHEN = '2026-01-15T18:00'
const REQUIRED = 'This field is required'
const FOREIGN = 'This field does not apply to this category'

test.group('Log entries: creation and validation', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.teardown(() => unfreezeNow())

  test('LOG-1 a water change of 20,5 L on a 60 L aquarium is stored with its author and shown with its share', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)

    const response = await postEntry(client, user, vivarium, {
      category: 'water_change',
      occurredAt: WHEN,
      volumeLiters: '20,5',
    })

    response.assertHeader('location', `/vivariums/${vivarium.id}`)
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'Entrée ajoutée au journal.',
    })
    const entry = await LogEntry.findByOrFail('vivarium_id', vivarium.id)
    assert.equal(entry.category, 'water_change')
    assert.equal(entry.volumeLiters, 20.5)
    assert.equal(entry.authorId, user.id)
    const [shown] = await logEntries(client, user, vivarium)
    assert.include(shown, { volumeLiters: 20.5, waterChangePercent: 34 })
    assert.deepEqual(renderedEntries(await activityPage(client, user, vivarium, { tab: 'log' })), [
      "Changement d'eau – 20,5 L · 34 % 18:00",
    ])

    for (const volumeLiters of ['20.5', '20,500']) {
      await postEntry(client, user, vivarium, {
        category: 'water_change',
        occurredAt: WHEN,
        volumeLiters,
      })
    }
    assert.deepEqual(
      await entriesOf(vivarium),
      Array(3).fill('2026-01-15T18:00:00Z water_change volumeLiters=20.5')
    )
  })

  test('LOG-1 on a tank without net volume, the water change shows its volume alone', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumWithLog({ volumeLiters: null }, owner)

    await postEntry(client, user, vivarium, {
      category: 'water_change',
      occurredAt: WHEN,
      volumeLiters: '20,5',
    })

    const [shown] = await logEntries(client, user, vivarium)
    assert.include(shown, { volumeLiters: 20.5, waterChangePercent: null })
    assert.deepEqual(renderedEntries(await activityPage(client, user, vivarium, { tab: 'log' })), [
      "Changement d'eau – 20,5 L 18:00",
    ])
  })

  test('LOG-2 a water change on a terrarium is refused', async ({ client, assert }) => {
    const { user, vivarium } = await terrarium()

    const response = await postEntry(client, user, vivarium, {
      category: 'water_change',
      occurredAt: WHEN,
      volumeLiters: '2',
    })

    assert.deepEqual(fieldErrors(response, 'category'), [
      'This category does not apply to this kind of tank',
    ])
    assert.deepEqual(await entriesOf(vivarium), [])
  })

  test('LOG-2 the pages of a terrarium receive neither water change nor top-off, those of an aquarium and a paludarium do', async ({
    client,
    assert,
  }) => {
    const { user, vivarium: dry } = await terrarium()
    const { vivarium: aquarium } = await vivariumWithLog({}, user)
    const { vivarium: paludarium } = await vivariumWithLog(
      { kind: 'paludarium', climate: 'tropical' },
      user
    )
    const tracked = await app.container.make(TrackedMeasureService)
    const withWater = [
      'water_change',
      'top_off',
      'product',
      'maintenance',
      'pruning',
      'note',
      'inhabitants',
    ]

    for (const [vivarium, expected] of [
      [dry, ['product', 'maintenance', 'pruning', 'note', 'inhabitants']],
      [aquarium, withWater],
      [paludarium, withWater],
    ] as const) {
      await tracked.add(vivarium, 'temperature')
      const { categories } = await activityProps(client, user, vivarium)
      assert.deepEqual(
        categories!.map(({ code }) => code),
        expected,
        vivarium.kind
      )
      for (const [page, component] of [
        ['/activity', 'activity/index'],
        ['', 'vivariums/show'],
        ['/charts/temperature', 'charts/show'],
      ]) {
        const url = `/vivariums/${vivarium.id}${page}`
        const logCategories = await reloadedProp<{ code: string }[]>(
          client,
          user,
          url,
          component,
          'logCategories'
        )
        assert.deepEqual(
          logCategories.map(({ code }) => code),
          expected,
          `${vivarium.kind}${page}`
        )
      }
    }
  })

  test('LOG-3 a water change with the volume {volume} is refused on its field')
    .with([
      { volume: null, message: REQUIRED },
      { volume: '0', message: 'Enter a number greater than 0' },
      { volume: '1000000', message: 'Enter a number up to 999999.99' },
      { volume: '20,555', message: 'Enter at most 2 decimals' },
    ])
    .run(async ({ client, assert }, { volume, message }) => {
      const { user, vivarium } = await vivariumWithLog()

      const response = await postEntry(client, user, vivarium, {
        category: 'water_change',
        occurredAt: WHEN,
        volumeLiters: volume,
      })

      assert.deepEqual(fieldErrors(response, 'volumeLiters'), [message])
      assert.deepEqual(await entriesOf(vivarium), [])
    })

  test('LOG-3 water changes of 999999,99 L and of 0,25 L are accepted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    for (const volumeLiters of ['999999,99', '0,25']) {
      await postEntry(client, user, vivarium, {
        category: 'water_change',
        occurredAt: WHEN,
        volumeLiters,
      })
    }

    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z water_change volumeLiters=0.25',
      '2026-01-15T18:00:00Z water_change volumeLiters=999999.99',
    ])
  })

  test('LOG-4 a field of another category is refused when creating an entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    const waterChange = await postEntry(client, user, vivarium, {
      category: 'water_change',
      occurredAt: WHEN,
      volumeLiters: '20',
      productName: 'Seachem Prime',
    })
    const note = await postEntry(client, user, vivarium, {
      category: 'note',
      occurredAt: WHEN,
      comment: 'Algae on the glass',
      volumeLiters: '20',
    })

    assert.deepEqual(fieldErrors(waterChange, 'productName'), [FOREIGN])
    assert.deepEqual(fieldErrors(note, 'volumeLiters'), [FOREIGN])
    assert.deepEqual(await entriesOf(vivarium), [])
  })

  test('LOG-5 a product without a name, with a name of spaces or of 101 characters is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const errors = []

    for (const productName of [null, '   ', 'x'.repeat(101)]) {
      const response = await postEntry(client, user, vivarium, {
        category: 'product',
        occurredAt: WHEN,
        productName,
      })
      errors.push(fieldErrors(response, 'productName'))
    }

    assert.deepEqual(errors, [[REQUIRED], [REQUIRED], ['Enter at most 100 characters']])
    assert.deepEqual(await entriesOf(vivarium), [])
  })

  test('LOG-5 a product name is stored without the spaces around it, with its case, and needs no dose', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    await postEntry(client, user, vivarium, {
      category: 'product',
      occurredAt: WHEN,
      productName: ' Seachem Prime ',
    })

    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z product productName=Seachem Prime',
    ])
  })

  test('LOG-6 the dose {dose} with the unit {doseUnit} is refused')
    .with([
      { dose: '5', doseUnit: null, field: 'doseUnit', message: 'Choose the unit of the dose' },
      { dose: null, doseUnit: 'ml', field: 'dose', message: 'Enter the dose, or remove the unit' },
      {
        dose: '5',
        doseUnit: 'cup',
        field: 'doseUnit',
        message: 'Choose one of the proposed values',
      },
      { dose: '0', doseUnit: 'ml', field: 'dose', message: 'Enter a number greater than 0' },
      { dose: '100000', doseUnit: 'ml', field: 'dose', message: 'Enter a number up to 99999.99' },
      { dose: '5,555', doseUnit: 'ml', field: 'dose', message: 'Enter at most 2 decimals' },
    ])
    .run(async ({ client, assert }, { dose, doseUnit, field, message }) => {
      const { user, vivarium } = await vivariumWithLog()

      const response = await postEntry(client, user, vivarium, {
        category: 'product',
        occurredAt: WHEN,
        productName: 'Easy-Life Profito',
        dose,
        doseUnit,
      })

      assert.deepEqual(fieldErrors(response, field), [message])
      assert.deepEqual(await entriesOf(vivarium), [])
    })

  test('LOG-6 a dose is stored with its unit and shown in the language of the user, the unit agreed with the number', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)

    for (const [productName, dose, doseUnit, occurredAt] of [
      ['Easy-Life Profito', '5,5', 'ml', '2026-01-15T18:00'],
      ['JBL Ferropol', '1', 'drop', '2026-01-15T17:00'],
      ['Seachem Flourish', '3', 'drop', '2026-01-15T16:00'],
    ]) {
      await postEntry(client, user, vivarium, {
        category: 'product',
        occurredAt,
        productName,
        dose,
        doseUnit,
      })
    }

    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T16:00:00Z product productName=Seachem Flourish dose=3 doseUnit=drop',
      '2026-01-15T17:00:00Z product productName=JBL Ferropol dose=1 doseUnit=drop',
      '2026-01-15T18:00:00Z product productName=Easy-Life Profito dose=5.5 doseUnit=ml',
    ])
    const shown = await logEntries(client, user, vivarium)
    assert.deepEqual(
      shown.map(({ productName, dose, doseUnit: unit }) => [productName, dose, unit]),
      [
        ['Easy-Life Profito', 5.5, 'ml'],
        ['JBL Ferropol', 1, 'drop'],
        ['Seachem Flourish', 3, 'drop'],
      ]
    )
    assert.deepEqual(renderedEntries(await activityPage(client, user, vivarium, { tab: 'log' })), [
      'Ajout de produit – Easy-Life Profito · 5,5 mL 18:00',
      'Ajout de produit – JBL Ferropol · 1 goutte 17:00',
      'Ajout de produit – Seachem Flourish · 3 gouttes 16:00',
    ])

    user.locale = 'en'
    await user.save()
    assert.deepEqual(renderedEntries(await activityPage(client, user, vivarium, { tab: 'log' })), [
      'Product dosing – Easy-Life Profito · 5.5 mL 6:00 PM',
      'Product dosing – JBL Ferropol · 1 drop 5:00 PM',
      'Product dosing – Seachem Flourish · 3 drops 4:00 PM',
    ])
  })

  test('LOG-7 a note without a comment or with a comment of spaces is refused, a pruning without a comment is accepted', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    const empty = await postEntry(client, user, vivarium, { category: 'note', occurredAt: WHEN })
    const spaces = await postEntry(client, user, vivarium, {
      category: 'note',
      occurredAt: WHEN,
      comment: '   ',
    })
    const long = await postEntry(client, user, vivarium, {
      category: 'pruning',
      occurredAt: WHEN,
      comment: 'x'.repeat(2001),
    })
    assert.deepEqual(fieldErrors(empty, 'comment'), [REQUIRED])
    assert.deepEqual(fieldErrors(spaces, 'comment'), [REQUIRED])
    assert.deepEqual(fieldErrors(long, 'comment'), ['Enter at most 2000 characters'])
    assert.deepEqual(await entriesOf(vivarium), [])

    const pruning = await postEntry(client, user, vivarium, {
      category: 'pruning',
      occurredAt: WHEN,
    })
    pruning.assertHeader('location', `/vivariums/${vivarium.id}`)
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z pruning'])
  })

  test('LOG-8 a date in the future, before the set-up date or at a time that does not exist is refused', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    const future = DateTime.now().setZone('Europe/Paris').plus({ minutes: 10 })
    const errors = []

    for (const occurredAt of [
      future.toFormat("yyyy-MM-dd'T'HH:mm"),
      '2024-12-31T23:30',
      /**
       * Change to summer time in Paris: 02:30 does not exist.
       */
      '2026-03-29T02:30',
    ]) {
      const response = await postEntry(client, user, vivarium, { category: 'pruning', occurredAt })
      errors.push(fieldErrors(response, 'occurredAt'))
    }

    assert.deepEqual(errors, [
      ['The date cannot be in the future'],
      ['The date cannot be before the set-up date of the tank'],
      ['This time does not exist in your time zone (change to summer time)'],
    ])
    assert.deepEqual(await entriesOf(vivarium), [])

    /**
     * The set-up date is compared with the local date: half past midnight
     * in Paris on that day is still the day before in UTC.
     */
    await postEntry(client, user, vivarium, { category: 'pruning', occurredAt: '2025-01-01T00:30' })
    assert.deepEqual(await entriesOf(vivarium), ['2024-12-31T23:30:00Z pruning'])
  })

  test('LOG-8 an entry is stored at its minute, an ambiguous time at its first occurrence', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)
    freezeNow('2027-11-02T12:00:00Z')

    for (const occurredAt of ['2026-01-15T18:42:37', '2027-10-31T02:30']) {
      await postEntry(client, user, vivarium, { category: 'pruning', occurredAt })
    }

    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T17:42:00Z pruning',
      '2027-10-31T00:30:00Z pruning',
    ])
  })

  test('LOG-9 entries at the same instant are all accepted and shown, the last created first', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    for (const form of [
      { category: 'note', comment: 'First' },
      { category: 'note', comment: 'Second' },
      { category: 'pruning', comment: 'Third' },
    ]) {
      await postEntry(client, user, vivarium, { ...form, occurredAt: WHEN })
    }

    const entries = await logEntries(client, user, vivarium)
    assert.deepEqual(
      entries.map(({ category, comment, occurredAt }) => `${occurredAt} ${category} ${comment}`),
      [
        '2026-01-15T18:00:00Z pruning Third',
        '2026-01-15T18:00:00Z note Second',
        '2026-01-15T18:00:00Z note First',
      ]
    )
  })

  test('LOG-10 creating an entry changes neither the history of readings nor the date of the last reading', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storeMeasures(vivarium, '2026-01-12T08:00:00Z', { ph: 7 })
    type Home = { vivariums: { lastMeasuredAt: string | null }[] }
    const state = async () => {
      const home = await client.get('/').withInertia().loginAs(user)
      const { days } = await activityProps(client, user, vivarium, { tab: 'readings' })
      return {
        measures: await measuresOf(vivarium),
        lastMeasuredAt: (home.inertiaProps as unknown as Home).vivariums[0].lastMeasuredAt,
        readings: itemsOf(days, 'reading').map(({ measuredAt }) => measuredAt),
      }
    }
    const before = await state()

    await postEntry(client, user, vivarium, {
      category: 'note',
      occurredAt: '2026-01-20T08:00',
      comment: 'Algae on the glass',
    })

    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-20T08:00:00Z note comment=Algae on the glass',
    ])
    assert.deepEqual(await state(), before)
    assert.deepEqual(before, {
      measures: ['2026-01-12T08:00:00Z ph=7'],
      lastMeasuredAt: '2026-01-12T08:00:00.000Z',
      readings: ['2026-01-12T08:00:00Z'],
    })
  })

  test('LOG-39 a top-off is accepted without a volume and with 1,5 L, shown without a share', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)

    await postEntry(client, user, vivarium, { category: 'top_off', occurredAt: '2026-01-15T17:00' })
    await postEntry(client, user, vivarium, {
      category: 'top_off',
      occurredAt: WHEN,
      volumeLiters: '1,5',
    })

    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T17:00:00Z top_off',
      '2026-01-15T18:00:00Z top_off volumeLiters=1.5',
    ])
    const shown = await logEntries(client, user, vivarium)
    assert.deepEqual(
      shown.map(({ volumeLiters, waterChangePercent }) => [volumeLiters, waterChangePercent]),
      [
        [1.5, null],
        [null, null],
      ]
    )
    assert.deepEqual(renderedEntries(await activityPage(client, user, vivarium, { tab: 'log' })), [
      "Compensation d'évaporation – 1,5 L 18:00",
      "Compensation d'évaporation 17:00",
    ])
  })

  test('LOG-39 a top-off is refused on a terrarium, and with a volume of 0 or of 1,555', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const dry = await terrarium(user)

    const onTerrarium = await postEntry(client, user, dry.vivarium, {
      category: 'top_off',
      occurredAt: WHEN,
    })
    const zero = await postEntry(client, user, vivarium, {
      category: 'top_off',
      occurredAt: WHEN,
      volumeLiters: '0',
    })
    const precise = await postEntry(client, user, vivarium, {
      category: 'top_off',
      occurredAt: WHEN,
      volumeLiters: '1,555',
    })

    assert.deepEqual(fieldErrors(onTerrarium, 'category'), [
      'This category does not apply to this kind of tank',
    ])
    assert.deepEqual(fieldErrors(zero, 'volumeLiters'), ['Enter a number greater than 0'])
    assert.deepEqual(fieldErrors(precise, 'volumeLiters'), ['Enter at most 2 decimals'])
    assert.deepEqual(await entriesOf(vivarium), [])
    assert.deepEqual(await entriesOf(dry.vivarium), [])
  })

  test('LOG-40 a maintenance without a task, with a task of spaces or of 101 characters is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const errors = []

    for (const task of [null, '   ', 'x'.repeat(101)]) {
      const response = await postEntry(client, user, vivarium, {
        category: 'maintenance',
        occurredAt: WHEN,
        task,
      })
      errors.push(fieldErrors(response, 'task'))
    }

    assert.deepEqual(errors, [[REQUIRED], [REQUIRED], ['Enter at most 100 characters']])
    assert.deepEqual(await entriesOf(vivarium), [])
  })

  test('LOG-40 a maintenance with a task and no comment is accepted and shows its task, a task of another category is refused', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumWithLog({}, owner)

    await postEntry(client, user, vivarium, {
      category: 'maintenance',
      occurredAt: WHEN,
      task: 'Rinçage du préfiltre',
    })
    const pruning = await postEntry(client, user, vivarium, {
      category: 'pruning',
      occurredAt: WHEN,
      task: 'Rinçage du préfiltre',
    })

    assert.deepEqual(fieldErrors(pruning, 'task'), ["Ce champ ne s'applique pas à cette catégorie"])
    assert.deepEqual(await entriesOf(vivarium), [
      '2026-01-15T18:00:00Z maintenance task=Rinçage du préfiltre',
    ])
    const [shown] = await logEntries(client, user, vivarium)
    assert.equal(shown.task, 'Rinçage du préfiltre')
    assert.deepEqual(renderedEntries(await activityPage(client, user, vivarium, { tab: 'log' })), [
      'Entretien – Rinçage du préfiltre 18:00',
    ])
  })
})
