import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { createDevice, storeDeviceMeasures } from '#tests/helpers/devices'
import { renderedButtons, renderedPage } from '#tests/helpers/responses'
import { activityPage, activityProps, activityUrl, outline } from '#tests/helpers/activity'
import {
  deleteEntry,
  entriesOf,
  postEntry,
  putEntry,
  reloadedProp,
  storeEntry,
} from '#tests/helpers/log'
import {
  deleteReading,
  measuresOf,
  postReading,
  putReading,
  readingUrl,
  storeMeasures,
  vivariumTracking,
  withQuery,
} from '#tests/helpers/measures'

const DAY = '2026-01-15'

/**
 * What the changes made from the activity page store, and where they go
 * back to (docs/features/20-activity.md).
 */
test.group('Activity: changes', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('ACT-14 an edited or deleted reading leads back to the same tab, filter and date, even once its day is empty', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await storeMeasures(vivarium, '2026-01-15T18:00:00Z', { ph: 7 })
    const { activity } = await activityProps(client, user, vivarium, {
      tab: 'readings',
      type: 'ph',
      date: DAY,
    })
    const back = `${activityUrl(vivarium)}?tab=readings&type=ph&date=${DAY}`

    const edit = await client
      .get(`${readingUrl(vivarium, '2026-01-15T18:00:00Z')}/edit`)
      .qs({ activity })
      .withInertia()
      .loginAs(user)
    edit.assertInertiaComponent('activity/index')
    edit.assertInertiaPropsContains({ tab: 'readings', filters: { type: 'ph' }, date: DAY })
    assert.equal(edit.inertiaProps.activity, activity)

    const refused = await putReading(
      client,
      user,
      vivarium,
      '2026-01-15T18:00:00Z',
      { measuredAt: '2026-01-15T18:00', values: { ph: '40' } },
      { activity }
    )
    const form = withQuery(`${readingUrl(vivarium, '2026-01-15T18:00:00Z')}/edit`, { activity })
    refused.assertHeader('location', form)
    await storeMeasures(vivarium, '2026-01-16T18:00:00Z', { ph: 7.2 })
    const conflict = await putReading(
      client,
      user,
      vivarium,
      '2026-01-15T18:00:00Z',
      { measuredAt: '2026-01-16T18:00', values: { ph: '7.1' } },
      { activity }
    )
    conflict.assertHeader('location', form)
    assert.deepEqual(await measuresOf(vivarium), [
      '2026-01-15T18:00:00Z ph=7',
      '2026-01-16T18:00:00Z ph=7.2',
    ])
    await deleteReading(client, user, vivarium, '2026-01-16T18:00:00Z')

    const moved = await putReading(
      client,
      user,
      vivarium,
      '2026-01-15T18:00:00Z',
      { measuredAt: '2026-01-10T18:00', values: { ph: '7.1' } },
      { activity }
    )
    moved.assertHeader('location', back)
    const deleted = await deleteReading(client, user, vivarium, '2026-01-10T18:00:00Z', {
      activity,
    })
    deleted.assertHeader('location', back)
    assert.isEmpty(await measuresOf(vivarium))
    const empty = await activityProps(client, user, vivarium, {
      tab: 'readings',
      type: 'ph',
      date: DAY,
    })
    assert.isEmpty(empty.days)
  })

  test('ACT-14 an edited or deleted log entry leads back to the same tab, filter and date, and without a context to the start', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const entry = await storeEntry(vivarium, user, 'note', '2026-01-15T18:00:00Z', {
      comment: 'Cloudy',
    })
    const { activity } = await activityProps(client, user, vivarium, {
      tab: 'log',
      category: 'note',
      date: DAY,
    })
    const back = `${activityUrl(vivarium)}?tab=log&category=note&date=${DAY}`
    const form = { category: 'pruning', occurredAt: '2026-01-10T18:00', comment: 'Rotala' }

    const edited = await putEntry(client, user, vivarium, entry.id, form, { activity })
    edited.assertHeader('location', back)
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-10T18:00:00Z pruning comment=Rotala'])
    const direct = await putEntry(client, user, vivarium, entry.id, form)
    direct.assertHeader('location', activityUrl(vivarium))
    const deleted = await deleteEntry(client, user, vivarium, entry.id, { activity })
    deleted.assertHeader('location', back)
    assert.isEmpty(await entriesOf(vivarium))
  })

  test('ACT-14 once the only item of the oldest day is deleted, the page opened on it shows the 20 oldest days', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const first = DateTime.fromISO('2026-01-01', { zone: 'utc' })
    for (let days = 0; days < 22; days++) {
      const day = first.plus({ days }).toISODate()
      await storeMeasures(vivarium, `${day}T12:00:00Z`, { ph: 7 })
    }
    const { activity } = await activityProps(client, user, vivarium, { date: '2026-01-01' })

    const deleted = await deleteReading(client, user, vivarium, '2026-01-01T12:00:00Z', {
      activity,
    })
    deleted.assertHeader('location', `${activityUrl(vivarium)}?date=2026-01-01`)
    const { days, older } = await activityProps(client, user, vivarium, { date: '2026-01-01' })
    assert.lengthOf(days, 20)
    assert.equal(days.at(-1)!.date, '2026-01-02')
    assert.isNull(older)
  })

  test('ACT-14 a context is read with the rules of the page and never leads elsewhere', async ({
    client,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    for (const [activity, expected] of [
      ['https://example.com/', ''],
      ['//example.com', ''],
      ['tab=log&type=ph&device=x&date=tomorrow&next=/admin', '?tab=log'],
      ['type=ph&category=note', '?type=ph'],
    ]) {
      await storeMeasures(vivarium, '2026-01-15T18:00:00Z', { ph: 7 })
      const response = await deleteReading(client, user, vivarium, '2026-01-15T18:00:00Z', {
        activity,
      })
      response.assertHeader('location', `${activityUrl(vivarium)}${expected}`)
    }
  })

  test('ACT-15 a reading created from the page leads back to the start, with the tab and the filter when they show it', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await storeMeasures(vivarium, '2026-01-14T18:00:00Z', { ph: 7 })
    const url = activityUrl(vivarium)
    const cases = [
      [{ type: 'ph', date: DAY }, { ph: '7' }, `${url}?type=ph`],
      [{ type: 'ph', date: DAY }, { kh: '6' }, url],
      [{ tab: 'readings', type: 'ph' }, { ph: '7', kh: '6' }, `${url}?tab=readings&type=ph`],
      [{ tab: 'readings', date: DAY }, { kh: '6' }, `${url}?tab=readings`],
      [{ tab: 'log' }, { ph: '7' }, url],
      [{ category: 'note' }, { ph: '7' }, url],
      [{ date: DAY }, { ph: '7' }, url],
    ] as [Record<string, string>, Record<string, string>, string][]
    for (const [index, [qs, values, expected]] of cases.entries()) {
      const { activity } = await activityProps(client, user, vivarium, qs)
      const response = await postReading(
        client,
        user,
        vivarium,
        { measuredAt: `2026-01-15T18:0${index}`, values },
        { from: 'activity', activity }
      )
      response.assertHeader('location', expected)
    }
    assert.lengthOf(await measuresOf(vivarium), cases.length + 2)

    const { device } = await createDevice(vivarium, 'Probe')
    await storeDeviceMeasures(device, '2026-01-15T17:00:00Z', { ph: 7 })
    const { activity } = await activityProps(client, user, vivarium, { tab: 'devices', type: 'ph' })
    const fromDevices = await postReading(
      client,
      user,
      vivarium,
      { measuredAt: '2026-01-15T19:00', values: { ph: '7' } },
      { from: 'activity', activity }
    )
    fromDevices.assertHeader('location', url)
  })

  test('ACT-15 a log entry created from the page has the category of its form, not the one of the filter, and leads back to where it shows', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const url = activityUrl(vivarium)
    const maintenance = {
      category: 'maintenance',
      occurredAt: '2026-01-15T18:00',
      task: 'Pump',
      comment: null,
    }
    const create = async (qs: Record<string, string>, form: Record<string, string | null>) => {
      const { activity } = await activityProps(client, user, vivarium, qs)
      return postEntry(client, user, vivarium, form, { from: 'activity', activity })
    }

    const other = await create({ category: 'water_change', date: DAY }, maintenance)
    other.assertHeader('location', url)
    assert.deepEqual(await entriesOf(vivarium), ['2026-01-15T18:00:00Z maintenance task=Pump'])

    const same = await create({ tab: 'log', category: 'maintenance', date: DAY }, maintenance)
    same.assertHeader('location', `${url}?tab=log&category=maintenance`)
    const fromReadings = await create({ tab: 'readings' }, maintenance)
    fromReadings.assertHeader('location', url)
    const fromLog = await create({ tab: 'log', category: 'note' }, maintenance)
    fromLog.assertHeader('location', url)
    const all = await create({}, maintenance)
    all.assertHeader('location', url)
    const { days } = await activityProps(client, user, vivarium)
    assert.deepEqual(outline(days), [
      `2026-01-15: ${Array.from({ length: 5 }, () => '18:00 maintenance').join(', ')}`,
    ])
  })

  test('ACT-15 what is created from the dashboard or from a chart leads back to it', async ({
    client,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const dashboard = `/vivariums/${vivarium.id}`
    const pages: { from: Record<string, string>; url: string }[] = [
      { from: { from: 'dashboard' }, url: dashboard },
      { from: { from: 'chart', chart: 'ph' }, url: `${dashboard}/charts/ph` },
    ]
    for (const [index, { from, url }] of pages.entries()) {
      const entry = await postEntry(client, user, vivarium, {
        category: 'pruning',
        occurredAt: '2026-01-15T18:00',
        ...from,
      })
      entry.assertHeader('location', url)
      const reading = await postReading(client, user, vivarium, {
        measuredAt: `2026-01-15T18:0${index}`,
        values: { ph: '7' },
        ...from,
      })
      reading.assertHeader('location', url)
    }
  })

  test('ACT-16 on an archived vivarium, the page stays readable without "Add" nor any action to write, and every change from it is refused', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'temperature'])
    const { device } = await createDevice(vivarium, 'Probe')
    const at = '2026-01-15T18:00:00Z'
    await storeMeasures(vivarium, at, { ph: 7 })
    const entry = await storeEntry(vivarium, user, 'pruning', at)
    const [measure] = await storeDeviceMeasures(device, at, { temperature: 25 })
    /**
     * "Add" is in the header and in the bottom bar.
     */
    const actions = async (tab: string) => {
      const page = await activityPage(client, user, vivarium, { tab })
      return {
        add: renderedButtons(page).filter((button) => button === 'Add').length,
        menus: [...renderedPage(page).matchAll(/aria-label="Actions (?:for|of) the /g)].length,
      }
    }
    assert.deepEqual(await actions('all'), { add: 2, menus: 2 })
    assert.deepEqual(await actions('devices'), { add: 2, menus: 0 })
    await vivarium.merge({ archivedAt: DateTime.now() }).save()

    for (const tab of ['all', 'readings', 'log', 'devices']) {
      assert.deepEqual(await actions(tab), { add: 0, menus: 0 }, tab)
    }
    const props = await activityProps(client, user, vivarium)
    assert.deepEqual(outline(props.days), ['2026-01-15: 18:00 ph=7, 18:00 pruning'])
    assert.isEmpty(
      await reloadedProp(client, user, activityUrl(vivarium), 'activity/index', 'readingFields')
    )

    const { activity } = await activityProps(client, user, vivarium, { type: 'ph', date: DAY })
    const reading = { measuredAt: '2026-01-15T18:00', values: { ph: '8' } }
    const note = { category: 'note', occurredAt: '2026-01-15T18:00', comment: 'Cloudy' }
    const remove = (path: string, form = {}) =>
      client
        .delete(`/vivariums/${vivarium.id}/${path}`)
        .qs({ activity })
        .withInertia()
        .header('referer', activityUrl(vivarium))
        .form(form)
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)
    for (const response of [
      await postReading(client, user, vivarium, reading, { from: 'activity', activity }),
      await putReading(client, user, vivarium, at, reading, { activity }),
      await deleteReading(client, user, vivarium, at, { activity }),
      await postEntry(client, user, vivarium, note, { from: 'activity', activity }),
      await putEntry(client, user, vivarium, entry.id, note, { activity }),
      await deleteEntry(client, user, vivarium, entry.id, { activity }),
      await remove(`device-measures/${measure.id}`),
      await remove(`devices/${device.id}/measures`, {
        from: '2026-01-15T00:00',
        to: '2026-01-15T23:59',
      }),
    ]) {
      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'This tank is archived: unarchive it to change it.',
      })
    }
    const refused = await putReading(client, user, vivarium, at, reading, { activity })
    refused.assertHeader('location', withQuery(`${readingUrl(vivarium, at)}/edit`, { activity }))
    assert.deepEqual(await measuresOf(vivarium), [`${at} ph=7`, `${at} temperature=25`])
    assert.deepEqual(await entriesOf(vivarium), [`${at} pruning`])
  })
})
