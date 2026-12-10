import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import type Vivarium from '#models/vivarium'
import Measure from '#models/measure'
import LogEntry from '#models/log_entry'
import ReadingRecorded from '#events/reading_recorded'
import LogEntryRecorded from '#events/log_entry_recorded'
import emitter from '@adonisjs/core/services/emitter'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { callTool, connectApp, expectStatus } from '#tests/helpers/assistants'
import { createDevice, asUser, sendMeasures, storeDeviceMeasures } from '#tests/helpers/devices'
import { deleteEntry, postEntry, putEntry, vivariumWithLog } from '#tests/helpers/log'
import {
  deleteReading,
  failWritesOf,
  measuresOf,
  postReading,
  putReading,
  storeMeasures,
  vivariumTracking,
} from '#tests/helpers/measures'
import { plannedUrl, sendForm, storePlanned, tasksUrl } from '#tests/helpers/routine'
import { saveRangesAndSchedule, trackedMeasureOf } from '#tests/helpers/schedule'
import { fakeEvents, restoreEvents } from '#tests/helpers/live_updates'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import RecurringTask from '#models/recurring_task'
import PlannedEntry from '#models/planned_entry'
import type { ApiResponse } from '@japa/api-client'

/**
 * The business events of the changes of a vivarium
 * (docs/features/16-live-updates.md, "Events").
 */

/**
 * A change answered by a redirection, whether it was accepted or refused:
 * the events tell which.
 */
function redirected(response: ApiResponse) {
  if (![302, 303].includes(response.status())) {
    throw new Error(`Expected a redirection, got ${response.status()}`)
  }
}

async function named(vivarium: Vivarium, name = 'Reef') {
  await vivarium.merge({ name }).save()
  return vivarium
}

const TASK = {
  category: 'pruning',
  frequency: 'week',
  interval: 1,
  weekdays: [7],
  startsOn: DateTime.now().toISODate()!,
}

test.group('Live updates: events', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.teardown(() => restoreEvents())
  group.each.teardown(() => unfreezeNow())

  test('LIV-1 recording, correcting then deleting a reading emits ReadingRecorded, ReadingCorrected then ReadingDeleted once each; a refused reading emits nothing', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await named(vivarium)
    const events = fakeEvents()

    redirected(
      await postReading(client, user, vivarium, {
        measuredAt: '2026-01-15T18:00',
        values: { ph: '7.2', kh: '6' },
      })
    )
    redirected(
      await putReading(client, user, vivarium, '2026-01-15T18:00:00Z', {
        measuredAt: '2026-01-15T18:00',
        values: { ph: '7.3', kh: '6' },
      })
    )
    redirected(await deleteReading(client, user, vivarium, '2026-01-15T18:00:00Z'))
    assert.deepEqual(events.emitted(), [
      'ReadingRecorded Reef',
      'ReadingCorrected Reef',
      'ReadingDeleted Reef',
    ])
    events.flush()

    await storeMeasures(vivarium, '2026-01-15T19:00:00Z', { ph: 7 })
    const refused = [
      await postReading(client, user, vivarium, {
        measuredAt: '2026-01-15T20:00',
        values: { ph: '99' },
      }),
      await postReading(client, user, vivarium, {
        measuredAt: '2026-01-15T19:00',
        values: { ph: '7.1' },
      }),
    ]
    await client.post(`/vivariums/${vivarium.id}/archive`).withCsrfToken().loginAs(user)
    refused.push(
      await postReading(client, user, vivarium, {
        measuredAt: '2026-01-15T21:00',
        values: { ph: '7.1' },
      })
    )
    for (const response of refused) {
      response.assertStatus(302)
    }
    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T19:00:00Z ph=7'])
    assert.deepEqual(events.emitted(), [])
  })

  test('LIV-2 a send of a sensor that records a measure emits one DeviceMeasuresReceived; a send that records none emits nothing', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['temperature', 'ph'])
    await named(vivarium)
    const { token } = await createDevice(vivarium)
    const events = fakeEvents()

    freezeNow('2026-01-15T18:00:00Z')
    const stored = await sendMeasures(client, token, {
      measures: [
        { type: 'temperature', value: 25 },
        { type: 'ph', value: 7 },
        { type: 'gh', value: 8 },
      ],
    })
    stored.assertStatus(200)
    assert.deepEqual(events.emitted(), ['DeviceMeasuresReceived Reef'])
    events.flush()

    /**
     * Refused (not tracked, out of bounds) or ignored (a manual measure
     * at the minute), then refused as a whole.
     */
    freezeNow('2026-01-15T19:00:00Z')
    await storeMeasures(vivarium, '2026-01-15T19:00:00Z', { ph: 7 })
    const none = await sendMeasures(client, token, {
      measures: [
        { type: 'gh', value: 8 },
        { type: 'temperature', value: 999 },
        { type: 'ph', value: 7.1 },
      ],
    })
    none.assertStatus(200)
    assert.deepEqual(
      none.body().measures.map(({ status }: { status: string }) => status),
      ['rejected', 'rejected', 'ignored']
    )
    expectStatus(await sendMeasures(client, token, { measures: 'none' }), 422)
    expectStatus(
      await sendMeasures(client, 'wrong-token', { measures: [{ type: 'temperature', value: 25 }] }),
      401
    )
    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    const archived = await sendMeasures(client, token, {
      measures: [{ type: 'temperature', value: 25 }],
    })
    archived.assertStatus(422)
    assert.deepEqual(events.emitted(), [])
  })

  test('LIV-3 deleting a measure of a sensor emits DeviceMeasureDeleted, a period one DeviceMeasuresPurged, an empty period nothing', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    await named(vivarium)
    const { device } = await createDevice(vivarium)
    const [single] = await storeDeviceMeasures(device, '2026-01-15T08:00:00Z', { temperature: 24 })
    for (const hour of ['10', '11', '12']) {
      await storeDeviceMeasures(device, `2026-01-15T${hour}:00:00Z`, { temperature: 25 })
    }
    const events = fakeEvents()

    const deleted = await asUser(
      client.delete(`/vivariums/${vivarium.id}/device-measures/${single.id}`),
      user,
      vivarium
    )
    redirected(deleted)
    const purge = (from: string, to: string) =>
      asUser(
        client.delete(`/vivariums/${vivarium.id}/devices/${device.id}/measures`).json({ from, to }),
        user,
        vivarium
      )
    await purge('2026-01-15T10:00', '2026-01-15T12:00')
    redirected(await purge('2026-01-16T10:00', '2026-01-16T12:00'))

    assert.lengthOf(await Measure.query().where('device_id', device.id), 0)
    assert.deepEqual(events.emitted(), ['DeviceMeasureDeleted Reef', 'DeviceMeasuresPurged Reef'])
  })

  test('LIV-4 recording, correcting and deleting a log entry emit their event; the entry that completes a planned entry emits LogEntryRecorded only', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    await named(vivarium)
    const planned = await storePlanned(vivarium, { category: 'maintenance', task: 'Filter' })
    const events = fakeEvents()

    redirected(
      await postEntry(client, user, vivarium, {
        category: 'pruning',
        occurredAt: '2026-01-15T18:00',
      })
    )
    const entry = await LogEntry.query().where('vivarium_id', vivarium.id).firstOrFail()
    redirected(
      await putEntry(client, user, vivarium, entry.id, {
        category: 'pruning',
        occurredAt: '2026-01-15T18:30',
      })
    )
    redirected(await deleteEntry(client, user, vivarium, entry.id))
    redirected(
      await postEntry(client, user, vivarium, {
        category: 'maintenance',
        task: 'Filter',
        occurredAt: '2026-01-15T19:00',
        plannedEntryId: planned.id,
      })
    )

    assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 1)
    assert.isNull(await PlannedEntry.find(planned.id))
    assert.deepEqual(events.emitted(), [
      'LogEntryRecorded Reef',
      'LogEntryCorrected Reef',
      'LogEntryDeleted Reef',
      'LogEntryRecorded Reef',
    ])
  })

  test('LIV-5 creating, updating and deleting a recurring task, then creating, updating and dropping a planned entry, emit their event once each', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    await named(vivarium)
    const events = fakeEvents()

    redirected(await sendForm(client, user, 'post', tasksUrl(vivarium), TASK))
    const task = await RecurringTask.query().where('vivarium_id', vivarium.id).firstOrFail()
    redirected(
      await sendForm(client, user, 'put', tasksUrl(vivarium, task), { ...TASK, comment: 'Stems' })
    )
    redirected(await sendForm(client, user, 'delete', tasksUrl(vivarium, task)))
    redirected(
      await sendForm(client, user, 'post', plannedUrl(vivarium), {
        category: 'maintenance',
        task: 'Pump',
      })
    )
    const entry = await PlannedEntry.query().where('vivarium_id', vivarium.id).firstOrFail()
    redirected(
      await sendForm(client, user, 'put', plannedUrl(vivarium, entry), {
        category: 'maintenance',
        task: 'Filter',
      })
    )
    redirected(await sendForm(client, user, 'delete', plannedUrl(vivarium, entry)))

    assert.deepEqual(events.emitted(), [
      'RecurringTaskCreated Reef',
      'RecurringTaskUpdated Reef',
      'RecurringTaskDeleted Reef',
      'PlannedEntryCreated Reef',
      'PlannedEntryUpdated Reef',
      'PlannedEntryDropped Reef',
    ])
  })

  test('LIV-6 the writing tools of the assistants emit the same events as the interface', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await named(vivarium)
    const { token } = await connectApp(user)
    const events = fakeEvents()
    const call = async (name: string, args: Record<string, unknown>) => {
      const result = await callTool(client, token, name, { vivariumId: vivarium.id, ...args })
      assert.isFalse(result.isError, `${name}: ${result.text}`)
      return result.data
    }

    const reading = await call('create_reading', {
      measuredAt: '2026-01-15T18:00',
      values: { ph: 7.2 },
    })
    await call('update_reading', { measuredAt: reading.measuredAt.utc, values: { ph: 7.3 } })
    const entry = await call('create_log_entry', {
      category: 'pruning',
      occurredAt: '2026-01-15T18:00',
    })
    await call('update_log_entry', { entryId: entry.id, comment: 'Stems' })
    const task = await call('create_recurring_task', {
      category: 'pruning',
      recurrence: { frequency: 'week', interval: 1, weekdays: [7] },
    })
    await call('update_recurring_task', { recurringTaskId: task.id, comment: 'Stems' })
    const planned = await call('create_planned_entry', { category: 'maintenance', task: 'Pump' })
    await call('update_planned_entry', { plannedEntryId: planned.id, task: 'Filter' })

    assert.deepEqual(events.emitted(), [
      'ReadingRecorded Reef',
      'ReadingCorrected Reef',
      'LogEntryRecorded Reef',
      'LogEntryCorrected Reef',
      'RecurringTaskCreated Reef',
      'RecurringTaskUpdated Reef',
      'PlannedEntryCreated Reef',
      'PlannedEntryUpdated Reef',
    ])
  })

  test('LIV-7 a reading whose transaction fails after it started writing emits no event', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await named(vivarium)
    await storeMeasures(vivarium, '2026-01-15T18:00:00Z', { kh: 6 })
    const events = fakeEvents()

    /**
     * The manual measure of the same minute is found once the vivarium is
     * locked, in the transaction.
     */
    const conflict = await postReading(client, user, vivarium, {
      measuredAt: '2026-01-15T18:00',
      values: { ph: '7.2', kh: '7' },
    })
    conflict.assertStatus(302)
    /**
     * The database refuses the write of the second type.
     */
    await failWritesOf('kh')
    const failed = await postReading(client, user, vivarium, {
      measuredAt: '2026-01-15T19:00',
      values: { ph: '7.2', kh: '7' },
    })
    failed.assertStatus(500)

    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T18:00:00Z kh=6'])
    assert.deepEqual(events.emitted(), [])
  })

  test('LIV-8 changing a tracked measure, a target range or a schedule, archiving a vivarium or creating a sensor emits no event of the feature', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const trackedMeasure = await trackedMeasureOf(vivarium, 'ph')
    const events = fakeEvents()

    const send = (request: ReturnType<typeof client.post>) =>
      asUser(request, user, vivarium, `/vivariums/${vivarium.id}`)
    redirected(
      await send(client.post(`/vivariums/${vivarium.id}/tracked-measures`).json({ code: 'kh' }))
    )
    redirected(
      await saveRangesAndSchedule(client, user, vivarium, trackedMeasure.id, {
        targetMin: '6.5',
        measureEveryDays: '7',
      })
    )
    redirected(await send(client.post(`/vivariums/${vivarium.id}/devices`).json({ name: 'Probe' })))
    redirected(await send(client.post(`/vivariums/${vivarium.id}/archive`)))

    await vivarium.refresh()
    assert.isTrue(vivarium.isArchived)
    assert.deepEqual(events.emitted(), [])
  })

  test('LIV-9 when a listener fails, the change answers as without it and is stored', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const { token } = await connectApp(user)
    const fail = () => {
      throw new Error('listener failure of the test')
    }
    emitter.on(ReadingRecorded, fail)
    emitter.on(LogEntryRecorded, fail)
    try {
      const reading = await postReading(client, user, vivarium, {
        measuredAt: '2026-01-15T18:00',
        values: { ph: '7.2' },
      })
      reading.assertStatus(302)
      reading.assertHeader('location', `/vivariums/${vivarium.id}`)
      const entry = await callTool(client, token, 'create_log_entry', {
        vivariumId: vivarium.id,
        category: 'pruning',
        occurredAt: '2026-01-15T18:00',
      })
      entry.response.assertStatus(200)
      assert.isFalse(entry.isError, entry.text)
    } finally {
      emitter.off(ReadingRecorded, fail)
      emitter.off(LogEntryRecorded, fail)
    }

    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T18:00:00Z ph=7.2'])
    assert.lengthOf(await LogEntry.query().where('vivarium_id', vivarium.id), 1)
  })
})
