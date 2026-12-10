import { test } from '@japa/runner'
import LogEntry from '#models/log_entry'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import VivariumMember from '#models/vivarium_member'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage } from '#tests/helpers/responses'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { postEntry, vivariumWithLog } from '#tests/helpers/log'
import {
  plannedUrl,
  sendForm,
  storePlanned,
  storeTask,
  tasksUrl,
  todoUrl,
} from '#tests/helpers/routine'

/**
 * Who sees and changes the routine and the planned entries of a vivarium
 * (docs/features/15-routine.md, "Qui peut faire quoi").
 */

const NOW = '2026-12-09T12:00:00Z'
const TASK = {
  category: 'pruning',
  frequency: 'week',
  interval: 1,
  weekdays: [7],
  startsOn: '2026-12-09',
}

test.group('Routine: access', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('RTN-27 a member manages the routine and the planned entries like the owner', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumWithLog()
    const member = await UserFactory.create()
    await VivariumMember.create({ vivariumId: vivarium.id, userId: member.id })

    const created = await sendForm(client, member, 'post', tasksUrl(vivarium), TASK)
    created.assertHeader('location', todoUrl(vivarium))
    const task = await RecurringTask.findByOrFail('vivarium_id', vivarium.id)
    const edited = await sendForm(client, member, 'put', tasksUrl(vivarium, task), {
      ...TASK,
      comment: 'Stems',
    })
    edited.assertStatus(303)
    await task.refresh()
    assert.equal(task.comment, 'Stems')
    const page = renderedPage(await client.get(todoUrl(vivarium)).loginAs(member))
    assert.include(page, 'Stems')
    assert.include(page, 'data-plan')
    assert.include(page, 'data-done')
    const done = await postEntry(
      client,
      member,
      vivarium,
      { category: 'pruning', occurredAt: '2026-12-09T09:00', recurringTaskId: task.id },
      { from: 'todo' }
    )
    done.assertHeader('location', todoUrl(vivarium))
    const entry = await LogEntry.findByOrFail('vivarium_id', vivarium.id)
    assert.equal(entry.recurringTaskId, task.id)
    assert.equal(entry.authorId, member.id)
    const deleted = await sendForm(client, member, 'delete', tasksUrl(vivarium, task))
    deleted.assertStatus(303)
    assert.isNull(await RecurringTask.find(task.id))

    const planned = await sendForm(client, member, 'post', plannedUrl(vivarium), {
      category: 'pruning',
    })
    planned.assertHeader('location', todoUrl(vivarium))
    const entryPlanned = await PlannedEntry.findByOrFail('vivarium_id', vivarium.id)
    const dropped = await sendForm(client, member, 'delete', plannedUrl(vivarium, entryPlanned))
    dropped.assertStatus(303)
    dropped.assertFlashMessage('notification', {
      type: 'success',
      message: 'Planned entry dropped.',
    })
    assert.isNull(await PlannedEntry.find(entryPlanned.id))
  })

  test('RTN-27 a user who is neither owner nor member gets 404 on every route, the page included', async ({
    client,
    assert,
  }) => {
    const { vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const planned = await storePlanned(vivarium, { category: 'pruning' })
    const stranger = await UserFactory.create()

    for (const response of [
      await client.get(todoUrl(vivarium)).withInertia().loginAs(stranger),
      await sendForm(client, stranger, 'post', tasksUrl(vivarium), TASK),
      await sendForm(client, stranger, 'put', tasksUrl(vivarium, task), TASK),
      await sendForm(client, stranger, 'delete', tasksUrl(vivarium, task)),
      await sendForm(client, stranger, 'post', plannedUrl(vivarium), { category: 'pruning' }),
      await sendForm(client, stranger, 'put', plannedUrl(vivarium, planned), {
        category: 'pruning',
      }),
      await sendForm(client, stranger, 'delete', plannedUrl(vivarium, planned)),
    ]) {
      response.assertStatus(404)
    }
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 1)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 1)
  })

  test('RTN-28 a task or a planned entry of another vivarium than that of the URL answers 404', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const { vivarium: other } = await vivariumWithLog({}, user)
    const task = await storeTask(
      other,
      { category: 'pruning' },
      { frequency: 'day', startsOn: '2026-12-01' }
    )
    const planned = await storePlanned(other, { category: 'pruning' })

    for (const response of [
      await sendForm(client, user, 'put', tasksUrl(vivarium, task), TASK),
      await sendForm(client, user, 'delete', tasksUrl(vivarium, task)),
      await sendForm(client, user, 'put', plannedUrl(vivarium, planned), { category: 'pruning' }),
      await sendForm(client, user, 'delete', plannedUrl(vivarium, planned)),
    ]) {
      response.assertStatus(404)
    }
    assert.isNotNull(await RecurringTask.find(task.id))
    assert.isNotNull(await PlannedEntry.find(planned.id))
  })
})
