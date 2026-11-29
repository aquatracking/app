import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import Measure from '#models/measure'
import MeasureType from '#models/measure_type'
import logger from '@adonisjs/core/services/logger'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { callTool, connectApp, listTools } from '#tests/helpers/assistants'
import { measuresOf, storeMeasures, vivariumTracking } from '#tests/helpers/measures'

const ALL_TOOLS = [
  'create_reading',
  'get_series',
  'get_vivarium',
  'list_readings',
  'list_vivariums',
  'update_reading',
]

test.group('Assistants: tools', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('MCP-14 a read-only connected app neither lists nor calls the writing tools', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const readOnly = await connectApp(user, ['read'])

    assert.deepEqual(await listTools(client, readOnly.token), [
      'get_series',
      'get_vivarium',
      'list_readings',
      'list_vivariums',
    ])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    for (const [name, args] of [
      ['create_reading', { values: { ph: 7.2 } }],
      ['update_reading', { measuredAt: '2026-01-15T17:00:00Z', values: { ph: 7.4 } }],
    ] as const) {
      const refused = await callTool(client, readOnly.token, name, {
        vivariumId: vivarium.id,
        ...args,
      })
      assert.deepEqual(refused.response.body().error, {
        code: -32602,
        message: `Tool ${name} not found`,
      })
    }
    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T17:00:00Z ph=7'])

    const other = await connectApp(await UserFactory.create(), ['read', 'write'])
    assert.deepEqual(await listTools(client, other.token), ALL_TOOLS)
  })

  test('MCP-15 list_vivariums returns the vivariums of the user only, archived ones marked', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ timezone: 'Europe/Paris', isAdmin: true }).create()
    await VivariumFactory.merge({ userId: user.id, name: 'Salon' }).create()
    await VivariumFactory.merge({
      userId: user.id,
      name: 'Ancien',
      archivedAt: DateTime.now(),
    }).create()
    const neighbour = await UserFactory.create()
    await VivariumFactory.merge({ userId: neighbour.id, name: 'Voisin' }).create()
    const { token } = await connectApp(user, ['read'])

    const { data } = await callTool(client, token, 'list_vivariums')

    assert.equal(data.timezone, 'Europe/Paris')
    assert.match(data.now.local, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    assert.deepEqual(
      data.vivariums.map((vivarium: { name: string; archived: boolean }) => [
        vivarium.name,
        vivarium.archived,
      ]),
      [
        ['Salon', false],
        ['Ancien', true],
      ]
    )
  })

  test('MCP-16 the tools answer "tank not found" for the vivarium of another user or an unknown one', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['ph'])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    const { token } = await connectApp(await UserFactory.create())

    for (const vivariumId of [vivarium.id, '01900000-0000-7000-8000-000000000000', 'not-a-uuid']) {
      for (const [name, args] of [
        ['get_vivarium', {}],
        ['list_readings', {}],
        ['get_series', { type: 'ph', range: '30d' }],
        ['create_reading', { values: { ph: 7.2 } }],
        ['update_reading', { measuredAt: '2026-01-15T17:00:00Z', values: { ph: 7.4 } }],
      ] as const) {
        const result = await callTool(client, token, name, { vivariumId, ...args })
        assert.isTrue(result.isError, `${name} ${vivariumId}`)
        assert.equal(result.text, 'Tank not found.', `${name} ${vivariumId}`)
      }
    }
    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T17:00:00Z ph=7'])
  })

  test('MCP-17 the read tools return the values of the dashboard, the history and the chart', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'])
    await storeMeasures(vivarium, DateTime.utc().minus({ days: 2 }).startOf('minute').toISO()!, {
      temperature: 25,
      ph: 7,
    })
    await storeMeasures(vivarium, DateTime.utc().minus({ days: 1 }).startOf('minute').toISO()!, {
      ph: 7.3,
    })
    const { token } = await connectApp(user, ['read'])

    const { data: details } = await callTool(client, token, 'get_vivarium', {
      vivariumId: vivarium.id,
    })
    assert.deepEqual(
      details.trackedMeasures.map(
        (tracked: { code: string; last: { value: number } | null; variation: number | null }) => [
          tracked.code,
          tracked.last?.value,
          tracked.variation,
        ]
      ),
      [
        ['temperature', 25, null],
        ['ph', 7.3, 0.3],
      ]
    )
    assert.include(details.trackedMeasures[1], { label: 'pH', min: 0, max: 14, decimals: 2 })

    const { data: history } = await callTool(client, token, 'list_readings', {
      vivariumId: vivarium.id,
    })
    assert.equal(history.totalReadings, 2)
    assert.deepEqual(
      history.readings.map((reading: { values: { code: string; value: number }[] }) =>
        reading.values.map(({ code, value }) => `${code}=${value}`)
      ),
      [['ph=7.3'], ['temperature=25', 'ph=7']]
    )

    const { data: filtered } = await callTool(client, token, 'list_readings', {
      vivariumId: vivarium.id,
      type: 'temperature',
    })
    assert.equal(filtered.totalReadings, 1)

    const { data: series } = await callTool(client, token, 'get_series', {
      vivariumId: vivarium.id,
      type: 'ph',
      range: '7d',
    })
    assert.equal(series.measureType.code, 'ph')
    assert.deepEqual(
      series.series.points.map((point: { value: number }) => point.value),
      [7, 7.3]
    )
    assert.equal(series.series.stats.max, 7.3)

    const unknown = await callTool(client, token, 'get_series', {
      vivariumId: vivarium.id,
      type: 'no2',
      range: '7d',
    })
    assert.isTrue(unknown.isError)
  })

  test('MCP-17 the tools give the pages of the history, the aggregated chart and the last reading of the dashboard', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const start = DateTime.utc().minus({ days: 6 }).startOf('minute')
    const ph = await MeasureType.findByOrFail('code', 'ph')
    await Measure.createMany(
      Array.from({ length: 501 }, (_, index) => ({
        vivariumId: vivarium.id,
        measureTypeId: ph.id,
        value: 7 + (index % 10) / 10,
        measuredAt: start.plus({ minutes: index * 15 }),
        source: 'manual' as const,
      }))
    )
    const { token } = await connectApp(user, ['read'])
    const last = start.plus({ minutes: 500 * 15 })

    const { data: vivariums } = await callTool(client, token, 'list_vivariums')
    assert.equal(
      vivariums.vivariums[0].lastReadingAt.utc,
      last.toISO({ suppressMilliseconds: true })
    )

    const { data: firstPage } = await callTool(client, token, 'list_readings', {
      vivariumId: vivarium.id,
    })
    assert.equal(firstPage.totalReadings, 501)
    assert.equal(firstPage.lastPage, 26)
    assert.lengthOf(firstPage.readings, 20)
    const { data: lastPage } = await callTool(client, token, 'list_readings', {
      vivariumId: vivarium.id,
      page: 26,
    })
    assert.lengthOf(lastPage.readings, 1)

    const { data: series } = await callTool(client, token, 'get_series', {
      vivariumId: vivarium.id,
      type: 'ph',
      range: '7d',
    })
    const chart = await client
      .get(`/vivariums/${vivarium.id}/charts/ph`)
      .qs({ range: '7d' })
      .withInertia()
      .loginAs(user)
    const chartSeries = (chart.inertiaProps as { series: Record<string, unknown> }).series
    assert.isNotEmpty(series.series.bins)
    assert.isEmpty(series.series.points)
    assert.deepEqual(
      { ...series.series, start: undefined, end: undefined },
      { ...chartSeries, start: undefined, end: undefined }
    )
  })

  test('MCP-18 create_reading records the reading at the local time of the user, truncated to the minute', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'], owner)
    const { token } = await connectApp(user)

    const result = await callTool(client, token, 'create_reading', {
      vivariumId: vivarium.id,
      measuredAt: '2026-01-15T18:00:37',
      values: { temperature: 25.5, ph: 7.2 },
    })

    assert.isFalse(result.isError, result.text)
    assert.deepEqual(result.data.measuredAt, {
      utc: '2026-01-15T17:00:00Z',
      local: '2026-01-15T18:00',
    })
    assert.deepEqual(await measuresOf(vivarium), [
      '2026-01-15T17:00:00Z ph=7.2',
      '2026-01-15T17:00:00Z temperature=25.5',
    ])
    const measures = await vivarium.related('measures').query()
    assert.isTrue(measures.every((measure) => measure.source === 'manual'))
  })

  test('MCP-18 create_reading refuses what the reading form refuses, in the language of the user', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Europe/Paris', locale: 'fr' }).create()
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph'], owner)
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    const { token } = await connectApp(user)
    const future = DateTime.now().setZone('Europe/Paris').plus({ hours: 1 })

    const cases: [Record<string, unknown>, string][] = [
      [{ values: { ph: 15 } }, 'values.ph: Saisissez un nombre entre 0 et 14'],
      [{ values: { kh: 6 } }, 'values.kh: Ce paramètre ne fait pas partie de ce relevé'],
      [
        { measuredAt: future.toFormat("yyyy-MM-dd'T'HH:mm"), values: { ph: 7 } },
        'measuredAt: La date ne peut pas être dans le futur',
      ],
      [
        { measuredAt: '2024-12-31T12:00', values: { ph: 7 } },
        'measuredAt: La date ne peut pas être antérieure à la mise en service du bac',
      ],
      [
        { measuredAt: '2027-03-28T02:30', values: { ph: 7 } },
        "measuredAt: Cette heure n'existe pas dans votre fuseau horaire (passage à l'heure d'été)",
      ],
      [
        { measuredAt: '2026-01-15T18:00', values: { temperature: 25, ph: 7.1 } },
        "Ce relevé a déjà une valeur de pH à cette date et heure. Modifiez le relevé existant depuis l'historique.",
      ],
      [
        { measuredAt: '2026-01-15T18:00+01:00', values: { temperature: 25 } },
        'measuredAt: Saisissez une date et une heure valides',
      ],
      [
        { measuredAt: '2026-01-15T17:00:00Z', values: { temperature: 25 } },
        'measuredAt: Saisissez une date et une heure valides',
      ],
      [{ values: {} }, 'values: Saisissez au moins une valeur'],
    ]
    for (const [args, message] of cases) {
      const result = await callTool(client, token, 'create_reading', {
        vivariumId: vivarium.id,
        ...args,
      })
      assert.isTrue(result.isError, JSON.stringify(args))
      assert.equal(result.text, message, JSON.stringify(args))
    }
    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T17:00:00Z ph=7'])
  })

  test('MCP-19 update_reading replaces, adds and moves values, and never removes any', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature', 'ph', 'kh'])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { temperature: 25, ph: 7 })
    const { token } = await connectApp(user)

    const replaced = await callTool(client, token, 'update_reading', {
      vivariumId: vivarium.id,
      measuredAt: '2026-01-15T17:00:00Z',
      values: { ph: 7.4, kh: 6 },
    })
    assert.isFalse(replaced.isError, replaced.text)
    assert.deepEqual(await measuresOf(vivarium), [
      '2026-01-15T17:00:00Z kh=6',
      '2026-01-15T17:00:00Z ph=7.4',
      '2026-01-15T17:00:00Z temperature=25',
    ])

    const moved = await callTool(client, token, 'update_reading', {
      vivariumId: vivarium.id,
      measuredAt: '2026-01-15T17:00:00Z',
      newMeasuredAt: '2026-01-15T19:30',
    })
    assert.isFalse(moved.isError, moved.text)
    assert.deepEqual(await measuresOf(vivarium), [
      '2026-01-15T19:30:00Z kh=6',
      '2026-01-15T19:30:00Z ph=7.4',
      '2026-01-15T19:30:00Z temperature=25',
    ])

    const nothing = await callTool(client, token, 'update_reading', {
      vivariumId: vivarium.id,
      measuredAt: '2026-01-15T19:30:00Z',
      values: {},
    })
    assert.isTrue(nothing.isError)

    const missing = await callTool(client, token, 'update_reading', {
      vivariumId: vivarium.id,
      measuredAt: '2026-01-15T17:00:00Z',
      values: { ph: 7 },
    })
    assert.isTrue(missing.isError)
    assert.equal(missing.text, 'No reading at this date and time.')
    assert.notInclude(await listTools(client, token), 'delete_reading')
  })

  test('MCP-19 update_reading without a new date keeps the instant of the second occurrence of a repeated hour', async ({
    client,
    assert,
  }) => {
    const owner = await UserFactory.merge({ timezone: 'Europe/Paris' }).create()
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'], owner)
    await storeMeasures(vivarium, '2025-10-26T01:30:00Z', { ph: 7 })
    const { token } = await connectApp(user)

    const result = await callTool(client, token, 'update_reading', {
      vivariumId: vivarium.id,
      measuredAt: '2025-10-26T01:30:00Z',
      values: { kh: 6 },
    })

    assert.isFalse(result.isError, result.text)
    assert.deepEqual(await measuresOf(vivarium), [
      '2025-10-26T01:30:00Z kh=6',
      '2025-10-26T01:30:00Z ph=7',
    ])
  })

  test('MCP-20 the writing tools are refused on an archived vivarium, the read tools work', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    vivarium.archivedAt = DateTime.now()
    await vivarium.save()
    const { token } = await connectApp(user)

    for (const [name, args] of [
      ['create_reading', { values: { ph: 7.2 } }],
      ['update_reading', { measuredAt: '2026-01-15T17:00:00Z', values: { ph: 7.4 } }],
    ] as const) {
      const result = await callTool(client, token, name, { vivariumId: vivarium.id, ...args })
      assert.isTrue(result.isError)
      assert.equal(result.text, 'This tank is archived: unarchive it to change it.')
    }
    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T17:00:00Z ph=7'])

    for (const [name, args] of [
      ['get_vivarium', {}],
      ['list_readings', {}],
      ['get_series', { type: 'ph', range: 'all' }],
    ] as const) {
      const result = await callTool(client, token, name, { vivariumId: vivarium.id, ...args })
      assert.isFalse(result.isError, name)
    }
  })

  test('MCP-21 the messages of the tools are in the language of the user', async ({
    client,
    assert,
  }) => {
    const messages: Record<string, string> = {}
    for (const locale of ['fr', 'en'] as const) {
      const { user } = await vivariumTracking(['ph'], await UserFactory.merge({ locale }).create())
      const { token } = await connectApp(user)
      const result = await callTool(client, token, 'get_vivarium', {
        vivariumId: '01900000-0000-7000-8000-000000000000',
      })
      messages[locale] = result.text
    }
    assert.deepEqual(messages, { fr: 'Bac introuvable.', en: 'Tank not found.' })
  })

  test('MCP-29 a tool call is logged without the values sent nor the token', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const { connectedApp, token } = await connectApp(user)
    const lines: unknown[] = []
    const info = logger.info.bind(logger)
    logger.info = ((...args: unknown[]) => {
      lines.push(args)
      return info(...(args as Parameters<typeof info>))
    }) as typeof logger.info
    try {
      await callTool(client, token, 'create_reading', {
        vivariumId: vivarium.id,
        values: { ph: 7.31 },
      })
    } finally {
      /**
       * Back to the method of the prototype.
       */
      delete (logger as { info?: unknown }).info
    }

    const [log] = lines.find((line) => (line as unknown[])[1] === 'MCP tool call') as [
      Record<string, unknown>,
    ]
    assert.containsSubset(log, {
      userId: user.id,
      connectedAppId: connectedApp.id,
      client: 'assistant.example.com',
      tool: 'create_reading',
      outcome: 'success',
    })
    const text = JSON.stringify(lines)
    assert.notInclude(text, '7.31')
    assert.notInclude(text, token)
  })
})
