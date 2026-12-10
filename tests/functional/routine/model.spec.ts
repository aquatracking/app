import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import PlannedEntry from '#models/planned_entry'
import RecurringTask from '#models/recurring_task'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { fieldErrors } from '#tests/helpers/responses'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { terrarium, vivariumWithLog } from '#tests/helpers/log'
import {
  pageText,
  plannedUrl,
  sendForm,
  storePlanned,
  storeTask,
  tasksUrl,
  todoPage,
} from '#tests/helpers/routine'

/**
 * The template and the recurrence of a recurring task, the template and
 * the date of a planned entry (docs/features/15-routine.md, "Modèle",
 * "Récurrence").
 */

/**
 * Wednesday 9 December 2026, at noon in UTC.
 */
const NOW = '2026-12-09T12:00:00Z'
const TODAY = '2026-12-09'

const SUNDAYS = { frequency: 'week', interval: 1, weekdays: [7], startsOn: TODAY }

test.group('Routine: template and recurrence', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('RTN-1 a water change of 15 L every Sunday is created from today, and shown with its title and summary', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { vivarium } = await vivariumWithLog({}, user)

    const response = await sendForm(client, user, 'post', tasksUrl(vivarium), {
      category: 'water_change',
      volumeLiters: '15',
      ...SUNDAYS,
    })

    response.assertStatus(302)
    response.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
    response.assertFlashMessage('notification', {
      type: 'success',
      message: 'Tâche ajoutée à la routine.',
    })
    const task = await RecurringTask.findByOrFail('vivarium_id', vivarium.id)
    assert.deepInclude(task.recurrence, {
      frequency: 'week',
      interval: 1,
      weekdays: [7],
      monthDay: null,
      monthWeek: null,
    })
    assert.deepEqual(task.period, { startsOn: TODAY, endsOn: null })
    assert.equal(task.volumeLiters, 15)

    const page = await client.get(`/vivariums/${vivarium.id}/todo?tab=routine`).loginAs(user)
    const text = pageText(page)
    assert.include(text, "Changement d'eau · 15 L")
    assert.include(text, 'Chaque dimanche')
  })

  test('RTN-2 the fields of a template are optional, but the rules of the log still apply', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    for (const template of [
      { category: 'water_change' },
      { category: 'maintenance' },
      { category: 'product' },
    ]) {
      const task = await sendForm(client, user, 'post', tasksUrl(vivarium), {
        ...template,
        ...SUNDAYS,
      })
      assert.deepEqual(fieldErrors(task, 'category'), [])
      task.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
      const planned = await sendForm(client, user, 'post', plannedUrl(vivarium), template)
      planned.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
    }
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 3)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 3)

    for (const [template, field] of [
      [{ category: 'note' }, 'comment'],
      [{ category: 'water_change', volumeLiters: '0' }, 'volumeLiters'],
      [{ category: 'product', productName: 'Prime', dose: '5' }, 'doseUnit'],
      [{ category: 'pruning', task: 'Stems' }, 'task'],
    ] as const) {
      for (const [url, extra] of [
        [tasksUrl(vivarium), SUNDAYS],
        [plannedUrl(vivarium), {}],
      ] as const) {
        const refused = await sendForm(client, user, 'post', url, { ...template, ...extra })
        assert.isNotEmpty(fieldErrors(refused, field), `${template.category} ${field} on ${url}`)
      }
    }
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 3)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 3)
  })

  test('RTN-3 a water change or a top-off is refused on a terrarium, as a task and as a planned entry', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await terrarium()

    for (const category of ['water_change', 'top_off']) {
      const task = await sendForm(client, user, 'post', tasksUrl(vivarium), {
        category,
        ...SUNDAYS,
      })
      assert.isNotEmpty(fieldErrors(task, 'category'))
      const planned = await sendForm(client, user, 'post', plannedUrl(vivarium), { category })
      assert.isNotEmpty(fieldErrors(planned, 'category'))
    }
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 0)
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 0)
  })

  test('RTN-4 a recurrence out of its bounds is refused, by the validator and by the database', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const base = { category: 'pruning', startsOn: TODAY }

    for (const [recurrence, field] of [
      [{ frequency: 'day', interval: 0 }, 'interval'],
      [{ frequency: 'day', interval: 366 }, 'interval'],
      [{ frequency: 'week', interval: 53, weekdays: [1] }, 'interval'],
      [{ frequency: 'month', interval: 13, monthDay: 1 }, 'interval'],
      [{ frequency: 'week', interval: 1, weekdays: [] }, 'weekdays'],
      [{ frequency: 'week', interval: 1 }, 'weekdays'],
      [{ frequency: 'month', interval: 1, monthDay: 32 }, 'monthDay'],
      [{ frequency: 'month', interval: 1, monthWeek: 5, weekdays: [6] }, 'monthWeek'],
      [{ frequency: 'month', interval: 1, monthDay: 1, monthWeek: 1, weekdays: [6] }, 'monthDay'],
      [{ frequency: 'year', interval: 1 }, 'frequency'],
    ] as const) {
      const refused = await sendForm(client, user, 'post', tasksUrl(vivarium), {
        ...base,
        ...recurrence,
      })
      assert.isNotEmpty(fieldErrors(refused, field), JSON.stringify(recurrence))
    }
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 0)

    for (const columns of [
      { frequency: 'day', interval: 0 },
      { frequency: 'day', interval: 366 },
      { frequency: 'week', interval: 53, weekdays: [1] },
      { frequency: 'month', interval: 13, month_day: 1 },
      { frequency: 'week', interval: 1, weekdays: [] },
      { frequency: 'week', interval: 1, weekdays: [8] },
      { frequency: 'month', interval: 1, month_day: 32 },
      { frequency: 'month', interval: 1, month_week: 5, weekdays: [6] },
      { frequency: 'month', interval: 1, month_day: 1, month_week: 1, weekdays: [6] },
      { frequency: 'day', interval: 1, weekdays: [1] },
    ]) {
      const insert = db.transaction(async (trx) =>
        trx.table('recurring_tasks').insert({
          id: crypto.randomUUID(),
          vivarium_id: vivarium.id,
          category: 'pruning',
          starts_on: TODAY,
          created_at: new Date(),
          updated_at: new Date(),
          ...columns,
          weekdays: 'weekdays' in columns ? db.raw('?::smallint[]', [columns.weekdays]) : null,
        })
      )
      const error = await insert.then(() => null).catch((caught: Error) => caught)
      assert.match(String(error?.message), /check constraint/, JSON.stringify(columns))
    }
  })

  test('RTN-5 the summary of each form of recurrence is written in French and in English', async ({
    client,
    assert,
  }) => {
    const expected = {
      fr: [
        'Tous les jours',
        'Tous les 3 jours',
        'Chaque mardi et vendredi',
        'Toutes les 2 semaines, le samedi',
        'Chaque mois, le 1er',
        'Tous les 2 mois, le 15',
        'Chaque mois, le dernier dimanche',
      ],
      en: [
        'Every day',
        'Every 3 days',
        'Every Tuesday and Friday',
        'Every 2 weeks, on Saturday',
        'Every month, on the 1st',
        'Every 2 months, on the 15th',
        'Every month, on the last Sunday',
      ],
    }
    for (const locale of ['fr', 'en'] as const) {
      const user = await UserFactory.merge({ locale }).create()
      const { vivarium } = await vivariumWithLog({}, user)
      const recurrences = [
        { frequency: 'day', interval: 1 },
        { frequency: 'day', interval: 3 },
        { frequency: 'week', interval: 1, weekdays: [2, 5] },
        { frequency: 'week', interval: 2, weekdays: [6] },
        { frequency: 'month', interval: 1, monthDay: 1 },
        { frequency: 'month', interval: 2, monthDay: 15 },
        { frequency: 'month', interval: 1, monthWeek: -1, weekdays: [7] },
      ] as const
      for (const [index, recurrence] of recurrences.entries()) {
        await storeTask(
          vivarium,
          { category: 'maintenance', task: `Task ${index}` },
          { ...recurrence, startsOn: TODAY }
        )
      }

      const response = await todoPage(client, user, vivarium, '?tab=routine')
      const summaries = Object.fromEntries(
        (response.inertiaProps.recurringTasks as { title: string; summary: string }[]).map(
          ({ title, summary }) => [title, summary]
        )
      )
      assert.deepEqual(
        recurrences.map((_, index) => summaries[`Task ${index}`]),
        expected[locale]
      )
    }
  })

  test('RTN-6 the category of a recurring task cannot change; that of a planned entry can, emptying the fields it does not have', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const task = await storeTask(
      vivarium,
      { category: 'water_change', volumeLiters: 15 },
      { frequency: 'week', weekdays: [7], startsOn: TODAY }
    )
    const refused = await sendForm(client, user, 'put', tasksUrl(vivarium, task), {
      category: 'maintenance',
      task: 'Filter',
      ...SUNDAYS,
    })
    assert.isNotEmpty(fieldErrors(refused, 'category'))
    await task.refresh()
    assert.equal(task.category, 'water_change')

    const entry = await storePlanned(vivarium, {
      category: 'product',
      productName: 'Prime',
      dose: 5,
      doseUnit: 'ml',
      comment: 'After the move',
    })
    const updated = await sendForm(client, user, 'put', plannedUrl(vivarium, entry), {
      category: 'maintenance',
      task: 'Filter',
      comment: 'After the move',
    })
    updated.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
    await entry.refresh()
    assert.deepInclude(entry.$attributes, {
      category: 'maintenance',
      task: 'Filter',
      productName: null,
      dose: null,
      doseUnit: null,
      comment: 'After the move',
    })
  })

  test('RTN-11 new dates are today or later, the end not before the start, with at least one date; unchanged dates are not checked again', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const base = { category: 'pruning', frequency: 'week', interval: 1, weekdays: [7] }

    for (const [dates, field] of [
      [{ startsOn: '2026-12-08' }, 'startsOn'],
      [{ startsOn: TODAY, endsOn: '2026-12-08' }, 'endsOn'],
      [{ startsOn: '2026-12-12', endsOn: '2026-12-10' }, 'endsOn'],
      [{ startsOn: TODAY, endsOn: '2026-12-11' }, 'endsOn'],
    ] as const) {
      const refused = await sendForm(client, user, 'post', tasksUrl(vivarium), {
        ...base,
        ...dates,
      })
      assert.isNotEmpty(fieldErrors(refused, field), JSON.stringify(dates))
    }
    const noDate = await sendForm(client, user, 'post', tasksUrl(vivarium), {
      ...base,
      startsOn: TODAY,
      endsOn: '2026-12-11',
    })
    assert.deepEqual(fieldErrors(noDate, 'endsOn'), [
      'No date of the recurrence falls in this period',
    ])
    assert.lengthOf(await RecurringTask.query().where('vivarium_id', vivarium.id), 0)

    const error = await db
      .transaction((trx) =>
        trx.table('recurring_tasks').insert({
          id: crypto.randomUUID(),
          vivarium_id: vivarium.id,
          category: 'pruning',
          frequency: 'day',
          interval: 1,
          starts_on: TODAY,
          ends_on: '2026-12-08',
          created_at: new Date(),
          updated_at: new Date(),
        })
      )
      .then(() => null)
      .catch((caught: Error) => caught)
    assert.match(String(error?.message), /recurring_tasks_period_check/)

    const started = await storeTask(
      vivarium,
      { category: 'maintenance', task: 'Filter' },
      { frequency: 'week', weekdays: [7], startsOn: '2026-11-09', endsOn: '2026-12-31' }
    )
    const kept = await sendForm(client, user, 'put', tasksUrl(vivarium, started), {
      ...base,
      category: 'maintenance',
      task: 'Pump',
      startsOn: '2026-11-09',
      endsOn: '2026-12-31',
    })
    kept.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
    await started.refresh()
    assert.equal(started.task, 'Pump')
  })

  test('RTN-15 a planned entry is neither created nor moved to a past date; an overdue one keeps its date when only its comment changes', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()

    const past = await sendForm(client, user, 'post', plannedUrl(vivarium), {
      category: 'pruning',
      dueOn: '2026-12-08',
    })
    assert.isNotEmpty(fieldErrors(past, 'dueOn'))
    assert.lengthOf(await PlannedEntry.query().where('vivarium_id', vivarium.id), 0)

    const overdue = await storePlanned(vivarium, { category: 'pruning' }, '2026-12-01')
    const moved = await sendForm(client, user, 'put', plannedUrl(vivarium, overdue), {
      category: 'pruning',
      dueOn: '2026-12-02',
    })
    assert.isNotEmpty(fieldErrors(moved, 'dueOn'))

    const commented = await sendForm(client, user, 'put', plannedUrl(vivarium, overdue), {
      category: 'pruning',
      dueOn: '2026-12-01',
      comment: 'Stems',
    })
    commented.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
    await overdue.refresh()
    assert.equal(overdue.dueDate, '2026-12-01')
    assert.equal(overdue.comment, 'Stems')
  })

  test('RTN-59 a recurring task and a planned entry are saved with instructions on every category; too long ones are refused, blank ones are absent', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumWithLog()
    const instructions = 'Reserved syringe.\nOn water change days: on the roots, water lowered.'
    const urls = [
      [tasksUrl(vivarium), SUNDAYS],
      [plannedUrl(vivarium), {}],
    ] as const
    const count = async () => {
      const tasks = await RecurringTask.query().where('vivarium_id', vivarium.id)
      const planned = await PlannedEntry.query().where('vivarium_id', vivarium.id)
      return tasks.length + planned.length
    }

    for (const template of [
      { category: 'water_change' },
      { category: 'top_off' },
      { category: 'product' },
      { category: 'maintenance' },
      { category: 'pruning' },
      { category: 'note', comment: 'Check the plants' },
    ]) {
      for (const [url, extra] of urls) {
        const response = await sendForm(client, user, 'post', url, {
          ...template,
          ...extra,
          instructions,
        })
        response.assertHeader('location', `/vivariums/${vivarium.id}/todo`)
      }
    }
    const tasks = await RecurringTask.query().where('vivarium_id', vivarium.id)
    const planned = await PlannedEntry.query().where('vivarium_id', vivarium.id)
    assert.lengthOf(tasks, 6)
    assert.lengthOf(planned, 6)
    assert.deepEqual(
      [...new Set([...tasks, ...planned].map((row) => row.instructions))],
      [instructions]
    )

    for (const [url, extra] of urls) {
      const refused = await sendForm(client, user, 'post', url, {
        category: 'pruning',
        ...extra,
        instructions: 'x'.repeat(2001),
      })
      assert.isNotEmpty(fieldErrors(refused, 'instructions'), url)
    }
    assert.equal(await count(), 12)

    for (const [url, extra] of urls) {
      await sendForm(client, user, 'post', url, {
        category: 'top_off',
        ...extra,
        instructions: '   ',
      })
    }
    const blank = [
      ...(await RecurringTask.query()
        .where('vivarium_id', vivarium.id)
        .where('category', 'top_off')),
      ...(await PlannedEntry.query()
        .where('vivarium_id', vivarium.id)
        .where('category', 'top_off')),
    ]
    assert.deepEqual(blank.map((row) => row.instructions ?? 'absent').sort(), [
      instructions,
      instructions,
      'absent',
      'absent',
    ])

    const edited = tasks.find(({ category }) => category === 'pruning')!
    const editedPlanned = planned.find(({ category }) => category === 'pruning')!
    await sendForm(client, user, 'put', tasksUrl(vivarium, edited), {
      category: edited.category,
      ...SUNDAYS,
      instructions: '',
    })
    await sendForm(client, user, 'put', plannedUrl(vivarium, editedPlanned), {
      category: editedPlanned.category,
      instructions: '',
    })
    await edited.refresh()
    await editedPlanned.refresh()
    assert.isNull(edited.instructions)
    assert.isNull(editedPlanned.instructions)
  })
})
