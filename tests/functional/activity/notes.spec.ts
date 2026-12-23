import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import ReadingNote from '#models/reading_note'
import logger from '@adonisjs/core/services/logger'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { rowCount } from '#tests/helpers/devices'
import { fieldErrors, renderedPage, textOf } from '#tests/helpers/responses'
import { callTool, connectApp } from '#tests/helpers/assistants'
import { entriesOf, storeEntry } from '#tests/helpers/log'
import { fakeEvents, restoreEvents } from '#tests/helpers/live_updates'
import {
  activityPage,
  activityProps,
  itemsOf,
  memberOf,
  outline,
  type ActivityQs,
} from '#tests/helpers/activity'
import {
  deleteReading,
  failWritesOf,
  measuresOf,
  notesOf,
  postReading,
  putReading,
  readingUrl,
  vivariumTracking,
} from '#tests/helpers/measures'

const AT = '2026-01-15T18:00:00Z'
const LATER = '2026-01-15T19:00:00Z'

function reading(time: string, values: Record<string, string | null>, note?: string | null) {
  return { measuredAt: `2026-01-15T${time}`, values, ...(note === undefined ? {} : { note }) }
}

/**
 * The note of a reading (docs/features/20-activity.md, ADR 0018).
 */
test.group('Activity: notes of the readings', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.teardown(() => restoreEvents())

  test('ACT-22 a reading is stored with its note, trimmed, without any log entry, and shows it with the readings only', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await storeEntry(vivarium, user, 'note', LATER, { comment: 'Cloudy' })

    await postReading(client, user, vivarium, reading('18:00', { ph: '7' }, '  Unstable\nvalue  '))
    await postReading(client, user, vivarium, reading('17:00', { ph: '7' }, '   '))

    assert.deepEqual(await measuresOf(vivarium), ['2026-01-15T17:00:00Z ph=7', `${AT} ph=7`])
    assert.deepEqual(await notesOf(vivarium), [`${AT} Unstable\nvalue`])
    assert.deepEqual(await entriesOf(vivarium), [`${LATER} note comment=Cloudy`])

    const shownNotes = async (qs: ActivityQs) => {
      const page = renderedPage(await activityPage(client, user, vivarium, qs))
      return [...page.matchAll(/<p[^>]*\sdata-reading-note[^>]*>([\s\S]*?)<\/p>/g)].map(
        ([, note]) => textOf(note)
      )
    }
    for (const qs of [{ tab: 'all' }, { tab: 'readings' }, { type: 'ph' }] as ActivityQs[]) {
      const { days } = await activityProps(client, user, vivarium, qs)
      assert.deepEqual(
        itemsOf(days, 'reading').map(({ note }) => note),
        ['Unstable\nvalue', null],
        JSON.stringify(qs)
      )
      assert.deepEqual(await shownNotes(qs), ['Unstable value'], JSON.stringify(qs))
    }
    for (const qs of [{ tab: 'log' }, { category: 'note' }] as ActivityQs[]) {
      const { days } = await activityProps(client, user, vivarium, qs)
      assert.deepEqual(outline(days), ['2026-01-15: 19:00 note'], JSON.stringify(qs))
      assert.deepEqual(await shownNotes(qs), [], JSON.stringify(qs))
    }
  })

  test('ACT-22 a note without any value or longer than 2000 characters is refused and nothing is created', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])

    const empty = await postReading(client, user, vivarium, reading('18:00', { ph: null }, 'Late'))
    assert.deepEqual(fieldErrors(empty, 'values'), ['Enter at least one value'])
    const long = await postReading(
      client,
      user,
      vivarium,
      reading('18:00', { ph: '7' }, 'x'.repeat(2001))
    )
    assert.lengthOf(fieldErrors(long, 'note'), 1)
    assert.isEmpty(await measuresOf(vivarium))
    assert.isEmpty(await notesOf(vivarium))

    await postReading(client, user, vivarium, reading('18:00', { ph: '7' }, 'x'.repeat(2000)))
    assert.deepEqual(await notesOf(vivarium), [`${AT} ${'x'.repeat(2000)}`])
  })

  test('ACT-23 an edited reading has its note in the form, changed, kept, moved with its date or emptied', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await postReading(client, user, vivarium, reading('18:00', { ph: '7' }, 'Unstable'))
    const edit = await client
      .get(`${readingUrl(vivarium, AT)}/edit`)
      .withInertia()
      .loginAs(user)
    edit.assertInertiaPropsContains({ editedReading: { note: 'Unstable' } })

    await putReading(client, user, vivarium, AT, reading('18:00', { ph: '7' }, 'Stable'))
    assert.deepEqual(await notesOf(vivarium), [`${AT} Stable`])
    await putReading(client, user, vivarium, AT, reading('19:00', { ph: '7' }))
    assert.deepEqual(await notesOf(vivarium), [`${LATER} Stable`])
    await putReading(client, user, vivarium, LATER, reading('18:00', { ph: '7' }, 'Moved'))
    assert.deepEqual(await notesOf(vivarium), [`${AT} Moved`])
    await putReading(client, user, vivarium, AT, reading('18:00', { ph: '7' }, ''))
    assert.isEmpty(await notesOf(vivarium))
    assert.deepEqual(await measuresOf(vivarium), [`${AT} ph=7`])
  })

  test('ACT-23 a change that fails on a measure leaves the note unchanged', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await postReading(client, user, vivarium, reading('18:00', { ph: '7' }, 'Unstable'))
    await failWritesOf('kh')

    for (const time of ['18:00', '19:00']) {
      const failed = await putReading(
        client,
        user,
        vivarium,
        AT,
        reading(time, { ph: '7.1', kh: '6' }, 'Changed')
      )
      failed.assertStatus(500)
      assert.deepEqual(await measuresOf(vivarium), [`${AT} ph=7`], time)
      assert.deepEqual(await notesOf(vivarium), [`${AT} Unstable`], time)
    }
    const created = await postReading(
      client,
      user,
      vivarium,
      reading('20:00', { kh: '6' }, 'Refused')
    )
    created.assertStatus(500)
    assert.lengthOf(await notesOf(vivarium), 1)
  })

  test('ACT-24 two readings that become one have both notes, the one already there first, once when they are the same', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh', 'gh'])
    const create = (time: string, code: string, note?: string) =>
      postReading(client, user, vivarium, reading(time, { [code]: '6' }, note))

    await create('18:00', 'ph', 'First')
    await create('18:00', 'kh', 'Second')
    assert.deepEqual(await notesOf(vivarium), [`${AT} First\nSecond`])
    await create('18:00', 'gh')
    assert.deepEqual(await notesOf(vivarium), [`${AT} First\nSecond`])

    /**
     * Moved: the reading of 19:00 joins the one of 20:00.
     */
    const move = async (there: string | undefined, moved: string | undefined, note?: string) => {
      const target = await vivariumTracking(['ph', 'kh'])
      await postReading(client, target.user, target.vivarium, reading('20:00', { ph: '6' }, there))
      await postReading(client, target.user, target.vivarium, reading('19:00', { kh: '6' }, moved))
      await putReading(
        client,
        target.user,
        target.vivarium,
        LATER,
        reading('20:00', { kh: '6' }, note)
      )
      assert.lengthOf(await measuresOf(target.vivarium), 2)
      const notes = await notesOf(target.vivarium)
      return notes.map((line) => line.slice(AT.length + 1))
    }
    assert.deepEqual(await move('There', 'Moved'), ['There\nMoved'])
    assert.deepEqual(await move('There', 'Moved', 'Changed'), ['There\nChanged'])
    assert.deepEqual(await move('Same', 'Same'), ['Same'])
    assert.deepEqual(await move('There', 'Moved', ''), ['There'])
    assert.deepEqual(await move(undefined, 'Moved'), ['Moved'])
    assert.deepEqual(await move('There', undefined), ['There'])
  })

  test('ACT-24 joined notes longer than 2000 characters are refused, by creation and by moving, and nothing changes', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    await postReading(client, user, vivarium, reading('18:00', { ph: '7' }, 'a'.repeat(1000)))
    await postReading(client, user, vivarium, reading('19:00', { kh: '6' }, 'b'.repeat(1000)))
    const measures = await measuresOf(vivarium)
    const notes = await notesOf(vivarium)

    const moved = await putReading(
      client,
      user,
      vivarium,
      LATER,
      reading('18:00', { kh: '6' }, 'b'.repeat(1000))
    )
    const created = await postReading(
      client,
      user,
      vivarium,
      reading('18:00', { kh: '6' }, 'c'.repeat(1000))
    )
    for (const response of [moved, created]) {
      assert.deepEqual(fieldErrors(response, 'note'), [
        'The note of the merged reading is longer than 2,000 characters. Shorten it.',
      ])
    }
    assert.deepEqual(await measuresOf(vivarium), measures)
    assert.deepEqual(await notesOf(vivarium), notes)

    await putReading(client, user, vivarium, LATER, reading('18:00', { kh: '6' }, 'b'.repeat(999)))
    assert.deepEqual(await notesOf(vivarium), [`${AT} ${'a'.repeat(1000)}\n${'b'.repeat(999)}`])
  })

  test('ACT-25 a deleted reading takes its note, not the note of the log of the same minute, and the account of the owner takes those of their vivariums', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storeEntry(vivarium, user, 'note', AT, { comment: 'Cloudy' })
    await postReading(client, user, vivarium, reading('18:00', { ph: '7' }, 'Unstable'))
    await postReading(client, user, vivarium, reading('19:00', { ph: '7' }, 'Kept'))

    await deleteReading(client, user, vivarium, AT)
    assert.deepEqual(await notesOf(vivarium), [`${LATER} Kept`])
    assert.deepEqual(await entriesOf(vivarium), [`${AT} note comment=Cloudy`])

    const admin = await UserFactory.merge({ isAdmin: true }).create()
    await client
      .delete(`/admin/users/${user.id}`)
      .withInertia()
      .header('referer', '/admin/users')
      .form({ email: user.email })
      .withCsrfToken()
      .loginAs(admin)
      .redirects(0)
    assert.equal(await rowCount('users', 'id', user.id), 0)
    assert.isEmpty(await ReadingNote.query().where('vivarium_id', vivarium.id))
  })

  test('ACT-26 the notes are refused on an archived vivarium, and a change of the note alone emits one ReadingCorrected', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumTracking(['ph'])
    const member = await memberOf(vivarium)
    await postReading(client, member, vivarium, reading('18:00', { ph: '7' }, 'Unstable'))

    const events = fakeEvents()
    await putReading(client, member, vivarium, AT, reading('18:00', { ph: '7' }, 'Stable'))
    assert.deepEqual(events.emitted(), [`ReadingCorrected ${vivarium.name}`])
    assert.deepEqual(await notesOf(vivarium), [`${AT} Stable`])
    restoreEvents()

    await vivarium.merge({ archivedAt: DateTime.now() }).save()
    for (const response of [
      await postReading(client, member, vivarium, reading('19:00', { ph: '7' }, 'New')),
      await putReading(client, member, vivarium, AT, reading('18:00', { ph: '7' }, 'Changed')),
      await deleteReading(client, member, vivarium, AT),
    ]) {
      response.assertFlashMessage('notification', {
        type: 'error',
        message: 'This tank is archived: unarchive it to change it.',
      })
    }
    assert.deepEqual(await notesOf(vivarium), [`${AT} Stable`])
  })

  test('ACT-27 an assistant creates, reads, replaces, keeps and clears the note of a reading', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    const { token } = await connectApp(user)
    const create = (time: string, note?: string) =>
      callTool(client, token, 'create_reading', {
        vivariumId: vivarium.id,
        measuredAt: `2026-01-15T${time}`,
        values: { ph: 7 },
        ...(note === undefined ? {} : { note }),
      })
    const update = (args: Record<string, unknown>) =>
      callTool(client, token, 'update_reading', {
        vivariumId: vivarium.id,
        measuredAt: AT,
        ...args,
      })
    const noteAfter = async (args: Record<string, unknown>) => {
      const { data } = await update(args)
      return data.note
    }

    const created = await create('18:00', ' Unstable ')
    assert.equal(created.data.note, 'Unstable')
    const blank = await create('17:00', '  ')
    assert.isFalse(blank.isError, blank.text)
    assert.isNull(blank.data.note)
    const listed = await callTool(client, token, 'list_readings', { vivariumId: vivarium.id })
    assert.deepEqual(
      listed.data.readings.map(({ note }: { note: string | null }) => note),
      ['Unstable', null]
    )
    const entries = await callTool(client, token, 'list_log_entries', { vivariumId: vivarium.id })
    assert.notInclude(entries.text, 'Unstable')

    assert.equal(await noteAfter({ values: { kh: 6 } }), 'Unstable')
    assert.equal(await noteAfter({ note: 'Stable' }), 'Stable')
    for (const note of ['', '   ']) {
      const refused = await update({ note })
      assert.isTrue(refused.isError)
      assert.equal(refused.text, 'The note cannot be blank. Send null to clear it.')
    }
    const long = await update({ note: 'x'.repeat(2001) })
    assert.isTrue(long.isError)
    assert.deepEqual(await notesOf(vivarium), [`${AT} Stable`])
    assert.isNull(await noteAfter({ note: null }))
    assert.isEmpty(await notesOf(vivarium))
    assert.deepEqual(await measuresOf(vivarium), [
      '2026-01-15T17:00:00Z ph=7',
      `${AT} kh=6`,
      `${AT} ph=7`,
    ])
  })

  test('ACT-27 an assistant that joins notes longer than 2000 characters is refused with the reason, and nothing changes', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph', 'kh'])
    const { token } = await connectApp(user)
    await postReading(client, user, vivarium, reading('18:00', { ph: '7' }, 'a'.repeat(1000)))
    const measures = await measuresOf(vivarium)
    const notes = await notesOf(vivarium)

    const refused = await callTool(client, token, 'create_reading', {
      vivariumId: vivarium.id,
      measuredAt: '2026-01-15T18:00',
      values: { kh: 6 },
      note: 'b'.repeat(1000),
    })
    assert.isTrue(refused.isError)
    assert.equal(
      refused.text,
      'note: The note of the merged reading is longer than 2,000 characters. Shorten it.'
    )
    assert.deepEqual(await measuresOf(vivarium), measures)
    assert.deepEqual(await notesOf(vivarium), notes)
  })

  test('ACT-27 the logs of a call have no note, whether it succeeds, is refused or fails in the database', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    const { token } = await connectApp(user)
    const lines: unknown[][] = []
    const own = logger as unknown as Record<string, unknown>
    for (const level of ['info', 'error'] as const) {
      own[level] = (...args: unknown[]) => lines.push(args)
    }
    try {
      /**
       * The null character is refused by PostgreSQL, in the insertion of
       * the note.
       */
      for (const [time, note] of [
        ['18:00', 'Secret remark'],
        ['19:00', `Secret remark ${'x'.repeat(2000)}`],
        ['20:00', 'Secret remark \u0000'],
      ]) {
        await callTool(client, token, 'create_reading', {
          vivariumId: vivarium.id,
          measuredAt: `2026-01-15T${time}`,
          values: { ph: 7.31 },
          note,
        })
      }
    } finally {
      /**
       * Back to the methods of the prototype.
       */
      delete own.info
      delete own.error
    }

    const calls = lines.filter(([, message]) => message === 'MCP tool call')
    assert.deepEqual(
      calls.map(([log]) => (log as { outcome: string }).outcome),
      ['success', 'E_VALIDATION_ERROR', 'E_INTERNAL']
    )
    const text = calls
      .map(([log]) => JSON.stringify(log) + String((log as { error?: Error }).error?.message))
      .join()
    assert.notInclude(text, 'Secret')
    assert.notInclude(text, '7.31')
    assert.deepEqual(await measuresOf(vivarium), [`${AT} ph=7.31`])
  })
})
