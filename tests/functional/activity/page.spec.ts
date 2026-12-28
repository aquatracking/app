import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type User from '#models/user'
import TrackedMeasure from '#models/tracked_measure'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { setRange } from '#tests/helpers/schedule'
import {
  fieldErrors,
  renderedButtons,
  renderedPage,
  selectedOptions,
  textOf,
} from '#tests/helpers/responses'
import { sidebarSections } from '#tests/helpers/vivariums'
import { postEntry, storeEntry, terrarium } from '#tests/helpers/log'
import { createDevice, storeDeviceMeasures } from '#tests/helpers/devices'
import { deleteReading, storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  activityPage,
  activityProps,
  activityUrl,
  itemsOf,
  memberOf,
  outline,
  renderedEntries,
  renderedMarks,
  renderedReadings,
  type ActivityQs,
} from '#tests/helpers/activity'

/**
 * The activity page of a vivarium: its tabs, its filters and its items
 * (docs/features/20-activity.md).
 */
test.group('Activity: page', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('ACT-1 the page has the readings and the log entries by day, the most recent first, a reading before the entries of its instant, and each tab has its own', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await storeEntry(vivarium, user, 'pruning', '2026-01-14T09:00:00Z')
    await storeMeasures(vivarium, '2026-01-14T10:00:00Z', { ph: 6.8 })
    const first = await storeEntry(vivarium, user, 'pruning', '2026-01-15T17:00:00Z')
    const second = await storeEntry(vivarium, user, 'note', '2026-01-15T17:00:00Z', {
      comment: 'Cloudy water',
    })
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { kh: 6, ph: 7 })
    await storeEntry(vivarium, user, 'maintenance', '2026-01-15T18:00:00Z', { task: 'Pump' })
    const together = [first, second]
      .sort((one, other) => (one.id < other.id ? 1 : -1))
      .map(({ category }) => `17:00 ${category}`)
      .join(', ')

    const all = await activityProps(client, user, vivarium)
    assert.deepEqual(outline(all.days), [
      `2026-01-15: 18:00 maintenance, 17:00 ph=7 kh=6, ${together}`,
      '2026-01-14: 10:00 ph=6.8, 09:00 pruning',
    ])
    const readings = await activityProps(client, user, vivarium, { tab: 'readings' })
    assert.deepEqual(outline(readings.days), [
      '2026-01-15: 17:00 ph=7 kh=6',
      '2026-01-14: 10:00 ph=6.8',
    ])
    const log = await activityProps(client, user, vivarium, { tab: 'log' })
    assert.deepEqual(outline(log.days), [
      `2026-01-15: 18:00 maintenance, ${together}`,
      '2026-01-14: 09:00 pruning',
    ])
  })

  test('ACT-2 the measures of the sensors are only in their tab, offered with a disabled sensor and not without any', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'temperature'])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    const tabsOf = (props: { tabs: { tab: string }[] }) => props.tabs.map(({ tab }) => tab)

    for (const tab of ['devices', 'unknown']) {
      const without = await activityProps(client, user, vivarium, { tab })
      assert.equal(without.tab, 'all', tab)
      assert.deepEqual(tabsOf(without), ['all', 'readings', 'log'])
      assert.deepEqual(outline(without.days), ['2026-01-15: 17:00 ph=7'], tab)
    }

    const { device } = await createDevice(vivarium, 'Probe')
    await storeDeviceMeasures(device, '2026-01-15T17:00:00Z', { temperature: 25 })
    await storeDeviceMeasures(device, '2026-01-16T17:00:00Z', { temperature: 25 })
    await device.merge({ disabledAt: DateTime.now() }).save()

    const devices = await activityProps(client, user, vivarium, { tab: 'devices' })
    assert.equal(devices.tab, 'devices')
    assert.deepEqual(tabsOf(devices), ['all', 'readings', 'log', 'devices'])
    assert.deepEqual(outline(devices.days), [
      '2026-01-16: Probe temperature',
      '2026-01-15: Probe temperature',
    ])
    for (const [tab, expected] of [
      ['all', ['2026-01-15: 17:00 ph=7']],
      ['readings', ['2026-01-15: 17:00 ph=7']],
      ['log', []],
    ] as const) {
      const { days } = await activityProps(client, user, vivarium, { tab })
      assert.deepEqual(outline(days), [...expected], tab)
    }
  })

  test('ACT-3 an item is under its local day, in the time zone of the user who looks', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['ph', 'temperature'])
    const { device } = await createDevice(vivarium, 'Probe')
    await storeMeasures(vivarium, '2026-01-15T23:30:00Z', { ph: 7 })
    await storeDeviceMeasures(device, '2026-01-15T23:30:00Z', { temperature: 25 })

    for (const [timezone, day] of [
      ['Europe/Paris', '2026-01-16'],
      ['America/Toronto', '2026-01-15'],
    ]) {
      const member = await memberOf(vivarium, { timezone })
      const all = await activityProps(client, member, vivarium)
      assert.deepEqual(outline(all.days), [`${day}: 23:30 ph=7`], timezone)
      const devices = await activityProps(client, member, vivarium, { tab: 'devices' })
      assert.deepEqual(outline(devices.days), [`${day}: Probe temperature`], timezone)
      const from = await activityProps(client, member, vivarium, { date: '2026-01-15' })
      assert.deepEqual(outline(from.days), [`${day}: 23:30 ph=7`], timezone)
    }
  })

  test('ACT-4 the sidebar has "Activity", without the history nor the log, for the owner, a member and on an archived vivarium', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const member = await memberOf(vivarium)
    const sections = async (viewer: User) =>
      sidebarSections(
        renderedPage(await client.get(activityUrl(vivarium)).loginAs(viewer)),
        vivarium
      )
    const expected = ['Dashboard', 'To do', 'Activity active', 'Population']

    for (const viewer of [user, member]) {
      const links = await sections(viewer)
      assert.deepEqual(links.slice(0, 4), expected)
      assert.notInclude(links, 'History')
      assert.notInclude(links, 'Log')
    }

    const ofOwner = await sections(user)
    assert.deepEqual(ofOwner.slice(4), ['Photos', 'Settings'])

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    const links = await sections(user)
    assert.include(links, 'Activity active')
    assert.notInclude(links, 'History')
    assert.notInclude(links, 'Log')
  })

  test('ACT-5 the page and the two former addresses do not exist for a stranger; the others are redirected to the tab without the filter', async ({
    client,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const member = await memberOf(vivarium)
    const stranger = await UserFactory.create()

    for (const path of ['activity', 'measures', 'log']) {
      const response = await client
        .get(`/vivariums/${vivarium.id}/${path}`)
        .withInertia()
        .loginAs(stranger)
        .redirects(0)
      response.assertStatus(404)
    }
    for (const viewer of [user, member]) {
      for (const [path, tab] of [
        ['measures?type=ph&source=devices&page=2', 'readings'],
        ['log?category=note', 'log'],
      ]) {
        const response = await client
          .get(`/vivariums/${vivarium.id}/${path}`)
          .loginAs(viewer)
          .redirects(0)
        response.assertStatus(302)
        response.assertHeader('location', `${activityUrl(vivarium)}?tab=${tab}`)
      }
    }
  })

  test('ACT-6 filtered by a parameter, the page has only the readings that contain it, with all their values, even when it is no longer tracked', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7, kh: 6 })
    await storeMeasures(vivarium, '2026-01-15T18:00:00Z', { kh: 5 })
    await storeEntry(vivarium, user, 'pruning', '2026-01-15T19:00:00Z')
    const expected = ['2026-01-15: 17:00 ph=7 kh=6']

    for (const tab of ['all', 'readings']) {
      const { days } = await activityProps(client, user, vivarium, { tab, type: 'ph' })
      assert.deepEqual(outline(days), expected, tab)
    }

    await TrackedMeasure.query().where('vivarium_id', vivarium.id).delete()
    const untracked = await activityProps(client, user, vivarium, { type: 'ph' })
    assert.deepEqual(outline(untracked.days), expected)
    assert.deepEqual(
      untracked.types!.map(({ code }) => code),
      ['ph', 'kh']
    )
  })

  test('ACT-6 the header has a menu, for the chart, only when filtered by a parameter the tab offers', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    await TrackedMeasure.query().where('vivarium_id', vivarium.id).delete()

    for (const [qs, shown] of [
      [{ type: 'ph' }, true],
      [{ tab: 'readings', type: 'ph' }, true],
      [{}, false],
      [{ type: 'kh' }, false],
      [{ tab: 'log', type: 'ph' }, false],
      [{ category: 'note' }, false],
    ] as [ActivityQs, boolean][]) {
      const page = renderedPage(await activityPage(client, user, vivarium, qs))
      assert.equal(page.includes('aria-label="More actions"'), shown, JSON.stringify(qs))
    }
  })

  test('ACT-7 filtered by a category, the page has only its entries; an unknown filter, or a category of another kind of vivarium, lists nothing', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    await storeEntry(vivarium, user, 'water_change', '2026-01-15T18:00:00Z', { volumeLiters: 10 })
    await storeEntry(vivarium, user, 'pruning', '2026-01-15T19:00:00Z')

    for (const tab of ['all', 'log']) {
      const { days } = await activityProps(client, user, vivarium, {
        tab,
        category: 'water_change',
      })
      assert.deepEqual(outline(days), ['2026-01-15: 18:00 water_change'], tab)
    }
    for (const qs of [
      { category: 'unknown' },
      { type: 'unknown' },
      { type: 'kh' },
    ] as ActivityQs[]) {
      const props = await activityProps(client, user, vivarium, qs)
      assert.deepEqual([props.days, props.older, props.newer], [[], null, null], JSON.stringify(qs))
    }

    const dry = await terrarium(user)
    await storeEntry(dry.vivarium, user, 'water_change', '2026-01-15T18:00:00Z', {
      volumeLiters: 10,
    })
    const props = await activityProps(client, user, dry.vivarium, { category: 'water_change' })
    assert.isEmpty(props.days)
    assert.notInclude(
      props.categories!.map(({ code }) => code),
      'water_change'
    )
  })

  test('ACT-8 the page has the tab and the filters of the URL as its choices, without the filters of another tab, and the parameter wins over the category', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'temperature'])
    const { device } = await createDevice(vivarium, 'Probe')
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    await storeEntry(vivarium, user, 'note', '2026-01-15T18:00:00Z', { comment: 'Cloudy' })
    await storeDeviceMeasures(device, '2026-01-15T19:00:00Z', { temperature: 25 })
    const qs = { type: 'ph', category: 'note', device: device.id }
    const none = { type: null, category: null, device: null }

    for (const [tab, filters, days] of [
      ['all', { ...none, type: 'ph' }, ['2026-01-15: 17:00 ph=7']],
      ['readings', { ...none, type: 'ph' }, ['2026-01-15: 17:00 ph=7']],
      ['log', { ...none, category: 'note' }, ['2026-01-15: 18:00 note']],
      ['devices', { ...none, type: 'ph', device: device.id }, []],
    ] as const) {
      const props = await activityProps(client, user, vivarium, { tab, ...qs })
      assert.equal(props.tab, tab)
      assert.deepEqual(props.filters, filters, tab)
      assert.deepEqual(outline(props.days), [...days], tab)
    }
    const { filters } = await activityProps(client, user, vivarium, { category: 'note' })
    assert.deepEqual(filters, { ...none, category: 'note' })
  })

  test('ACT-8 the page rendered by the server has the tab and the filters of the URL selected', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'temperature'])
    const { device } = await createDevice(vivarium, 'Probe A')
    const { device: other } = await createDevice(vivarium, 'Probe B')
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    await storeEntry(vivarium, user, 'water_change', '2026-01-15T18:00:00Z', { volumeLiters: 20 })
    await storeDeviceMeasures(device, '2026-01-15T19:00:00Z', { temperature: 25, ph: 7 })
    await storeDeviceMeasures(other, '2026-01-15T20:00:00Z', { temperature: 25, ph: 7 })

    for (const [qs, tab, selected] of [
      [{}, 'All', { 'activity-filter': '' }],
      [{ type: 'ph', category: 'water_change' }, 'All', { 'activity-filter': 'type:ph' }],
      [{ category: 'water_change' }, 'All', { 'activity-filter': 'category:water_change' }],
      [{ tab: 'readings', type: 'ph' }, 'Readings', { 'activity-filter': 'type:ph' }],
      [{ tab: 'readings', category: 'water_change' }, 'Readings', { 'activity-filter': '' }],
      [
        { tab: 'log', category: 'water_change' },
        'Log',
        { 'activity-filter': 'category:water_change' },
      ],
      [{ tab: 'log', type: 'ph' }, 'Log', { 'activity-filter': '' }],
      [
        { tab: 'devices', device: device.id, type: 'ph' },
        'Sensors',
        { 'activity-device': device.id, 'activity-type': 'ph' },
      ],
      [{ tab: 'devices' }, 'Sensors', { 'activity-device': '', 'activity-type': '' }],
    ] as [ActivityQs, string, Record<string, string>][]) {
      const page = await activityPage(client, user, vivarium, qs)
      const tabs = [...renderedPage(page).matchAll(/<a[^>]*\srole="tab"[^>]*>[\s\S]*?<\/a>/g)]
      assert.deepEqual(
        tabs
          .filter(([html]) => html.includes('aria-selected="true"'))
          .map(([html]) => textOf(html)),
        [tab],
        JSON.stringify(qs)
      )
      for (const [select, value] of Object.entries(selected)) {
        assert.deepEqual(selectedOptions(page, select), [value], JSON.stringify(qs))
      }
    }
  })

  test(
    'ACT-8 the category {category} on a {kind} lists nothing, with all the categories as the choice of the filter'
  )
    .with([
      { kind: 'aquarium', category: 'feeding' },
      { kind: 'terrarium', category: 'water_change' },
      { kind: 'terrarium', category: 'top_off' },
    ] as const)
    .run(async ({ client, assert }, { kind, category }) => {
      const { user, vivarium } =
        kind === 'terrarium' ? await terrarium() : await vivariumTracking([])
      await storeEntry(vivarium, user, 'pruning', '2026-01-15T18:00:00Z')

      const page = await activityPage(client, user, vivarium, { tab: 'log', category })

      assert.deepEqual(renderedEntries(page), [])
      assert.deepEqual(selectedOptions(page, 'activity-filter'), [''])
      assert.include(textOf(renderedPage(page)), 'All categories')
      assert.include(textOf(renderedPage(page)), 'Nothing with this filter')
    })

  test('LOG-14 a tab without anything shows its empty state and "Add", except the sensors, and a filter without result says so', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await createDevice(vivarium, 'Probe')
    const filteredText = 'Nothing with this filter'

    /**
     * Besides the one of the empty state, "Add" is in the header and in
     * the bottom bar.
     */
    for (const [tab, title, buttons] of [
      ['all', 'No activity', ['Add', 'Add', 'Add']],
      ['readings', 'No readings', ['Add', 'Add', 'Add']],
      ['log', 'No entries', ['Add', 'Add', 'Add']],
      ['devices', 'No sensor measures', ['Add', 'Add']],
    ] as const) {
      const empty = await activityPage(client, user, vivarium, { tab })
      assert.include(textOf(renderedPage(empty)), title)
      assert.notInclude(textOf(renderedPage(empty)), filteredText)
      assert.deepEqual(
        renderedButtons(empty).filter((button) => button === 'Add'),
        [...buttons],
        tab
      )
    }

    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    await storeEntry(vivarium, user, 'pruning', '2026-01-15T18:00:00Z')
    for (const [qs, title] of [
      [{ category: 'water_change' }, 'No activity'],
      [{ tab: 'log', category: 'water_change' }, 'No entries'],
      [{ tab: 'readings', type: 'kh' }, 'No readings'],
    ] as [ActivityQs, string][]) {
      const page = await activityPage(client, user, vivarium, qs)
      assert.include(textOf(renderedPage(page)), filteredText)
      assert.notInclude(textOf(renderedPage(page)), title)
      assert.deepEqual([...renderedEntries(page), ...renderedReadings(page)], [])
      assert.deepEqual(
        renderedButtons(page).filter((button) => button === 'Add'),
        ['Add', 'Add']
      )
    }
  })

  test('ACT-9 the parameter does not go to nor from the sensors, the date does; a sensor and a parameter combine, among the parameters of the sensor, and a list of one choice is not offered', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'temperature'])
    const { device: first } = await createDevice(vivarium, 'Probe A')
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    await storeDeviceMeasures(first, '2026-01-15T17:00:00Z', { temperature: 25 })
    const date = '2026-01-15'
    const qsOf = (props: Awaited<ReturnType<typeof activityProps>>, tab: string) =>
      props.tabs.find((other) => other.tab === tab)!.qs

    const all = await activityProps(client, user, vivarium, { type: 'ph', date })
    assert.deepEqual(qsOf(all, 'devices'), { tab: 'devices', date })
    assert.deepEqual(qsOf(all, 'readings'), { tab: 'readings', type: 'ph', date })
    assert.deepEqual(qsOf(all, 'log'), { tab: 'log', date })
    const log = await activityProps(client, user, vivarium, { tab: 'log', category: 'note', date })
    assert.deepEqual(qsOf(log, 'all'), { category: 'note', date })
    assert.deepEqual(qsOf(log, 'readings'), { tab: 'readings', date })

    const single = await activityProps(client, user, vivarium, { tab: 'devices' })
    assert.isNull(single.devices)
    assert.isNull(single.types)
    const chosen = await activityProps(client, user, vivarium, {
      tab: 'devices',
      device: first.id,
      type: 'temperature',
      date,
    })
    assert.deepEqual(chosen.devices, [{ id: first.id, name: 'Probe A' }])
    assert.deepEqual(
      chosen.types!.map(({ code }) => code),
      ['temperature']
    )
    for (const tab of ['readings', 'log']) {
      assert.deepEqual(qsOf(chosen, tab), { tab, date })
    }
    assert.deepEqual(qsOf(chosen, 'all'), { date })

    const { device: second } = await createDevice(vivarium, 'probe b')
    await second.merge({ disabledAt: DateTime.now() }).save()
    await storeDeviceMeasures(second, '2026-01-15T18:00:00Z', { temperature: 24, ph: 7 })
    const both = await activityProps(client, user, vivarium, { tab: 'devices' })
    assert.deepEqual(
      both.devices!.map(({ name }) => name),
      ['Probe A', 'probe b']
    )
    assert.deepEqual(both.types!.map(({ code }) => code).sort(), ['ph', 'temperature'])
    const ofFirst = await activityProps(client, user, vivarium, {
      tab: 'devices',
      device: first.id,
    })
    assert.isNull(ofFirst.types)
    const combined = await activityProps(client, user, vivarium, {
      tab: 'devices',
      device: second.id,
      type: 'temperature',
    })
    assert.deepEqual(outline(combined.days), ['2026-01-15: probe b temperature'])
    const byType = await activityProps(client, user, vivarium, {
      tab: 'devices',
      type: 'temperature',
    })
    assert.deepEqual(outline(byType.days), ['2026-01-15: Probe A temperature, probe b temperature'])
  })

  test('ACT-13 each value has its status in the current range, also when it is not the one of the filter, and none without a range or once untracked', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh', 'gh', 'no3'])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7, kh: 9, gh: 8, no3: 60 })
    await setRange(vivarium, 'ph', { targetMin: 6, targetMax: 8 })
    await setRange(vivarium, 'kh', { targetMax: 6, alertMax: 12 })
    await setRange(vivarium, 'no3', { alertMax: 50 })
    const statuses = async () => {
      const { days } = await activityProps(client, user, vivarium, { type: 'ph' })
      return Object.fromEntries(
        itemsOf(days, 'reading').flatMap(({ measures }) =>
          measures.map(({ measureType, status }) => [measureType.code, status])
        )
      )
    }

    assert.deepEqual(await statuses(), { ph: 'on_target', kh: 'watch', gh: null, no3: 'alert' })

    /**
     * As rendered by the server (SSR): a label, not only a colour, and no
     * mark for a value on target or without a range.
     */
    for (const qs of [{}, { type: 'ph' }] as ActivityQs[]) {
      const page = await activityPage(client, user, vivarium, qs)
      assert.deepEqual(renderedMarks(page).sort(), ['alert: Out of limits', 'watch: Watch'])
    }

    await setRange(vivarium, 'kh', { targetMax: 10 })
    const untracked = await setRange(vivarium, 'no3', { alertMax: 50 })
    await untracked.delete()
    assert.deepEqual(await statuses(), { ph: 'on_target', kh: 'on_target', gh: null, no3: null })
  })

  test('ACT-28 the title, the navigation, the tabs, an entry and a refusal are in the language of the user', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const french = await memberOf(vivarium, { locale: 'fr' })
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    await storeEntry(vivarium, user, 'water_change', '2026-01-15T18:00:00Z', { volumeLiters: 20 })
    await createDevice(vivarium, 'Probe')

    for (const [viewer, tabs, entry, add, required] of [
      [
        user,
        ['All', 'Readings', 'Log', 'Sensors'],
        'Water change – 20 L 6:00 PM',
        'Add',
        'This field is required',
      ],
      [
        french,
        ['Tout', 'Relevés', 'Journal', 'Capteurs'],
        "Changement d'eau – 20 L 18:00",
        'Ajouter',
        'Ce champ est obligatoire',
      ],
    ] as const) {
      const page = await activityPage(client, viewer, vivarium)
      const links = renderedPage(page).matchAll(/<a[^>]*\srole="tab"[^>]*>([\s\S]*?)<\/a>/g)
      assert.deepEqual(
        [...links].map(([, label]) => textOf(label)),
        [...tabs]
      )
      assert.isTrue(renderedEntries(page)[0].startsWith(entry), renderedEntries(page)[0])
      assert.include(renderedButtons(page), add)
      const refused = await postEntry(client, viewer, vivarium, {
        category: 'water_change',
        occurredAt: '2026-01-15T18:00',
      })
      assert.deepEqual(fieldErrors(refused, 'volumeLiters'), [required])
    }

    await vivarium.merge({ archivedAt: DateTime.now() }).save()

    for (const [viewer, title, message] of [
      [user, 'Activity', 'This tank is archived: unarchive it to change it.'],
      [french, 'Activité', 'Ce bac est archivé : désarchivez-le pour le modifier.'],
    ] as const) {
      const response = await client.get(activityUrl(vivarium)).loginAs(viewer)
      const html = renderedPage(response)
      assert.match(response.text(), new RegExp(`<title[^>]*>${title}`))
      assert.include(sidebarSections(html, vivarium), `${title} active`)
      const refused = await deleteReading(client, viewer, vivarium, '2026-01-15T17:00:00Z')
      refused.assertFlashMessage('notification', { type: 'error', message })
    }
  })
})
