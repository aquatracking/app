import { readFile } from 'node:fs/promises'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import limiter from '@adonisjs/limiter/services/main'
import i18nManager from '@adonisjs/i18n/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { recurrenceSummary } from '#helpers/routine_labels'
import type { Recurrence } from '#models/recurring_task'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import { vivariumWithLog } from '#tests/helpers/log'
import {
  pageText,
  sendForm,
  storePlanned,
  storeTask,
  tasksUrl,
  todoUrl,
} from '#tests/helpers/routine'

/**
 * Texts of the routine in both languages (docs/features/15-routine.md).
 */

const NOW = '2026-12-09T12:00:00Z'

/**
 * The keys of a group of messages, flattened: "agenda.due", …
 */
function keysOf(messages: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? keysOf(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`]
  )
}

function recurrence(changes: Partial<Recurrence>): Recurrence {
  return {
    frequency: 'day',
    interval: 1,
    weekdays: null,
    monthDay: null,
    monthWeek: null,
    ...changes,
  }
}

test.group('Routine: languages', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())

  test('RTN-38 the labels, ranks, summaries, confirmations and notifications of the routine exist in fr and en, and agree in number', async ({
    client,
    assert,
  }) => {
    const fr = i18nManager.locale('fr')
    const en = i18nManager.locale('en')
    const messages = async (locale: string) =>
      JSON.parse(await readFile(app.makePath(`resources/lang/${locale}/routine.json`), 'utf8'))
    const [frMessages, enMessages] = [await messages('fr'), await messages('en')]
    assert.deepEqual(keysOf(frMessages).sort(), keysOf(enMessages).sort())

    const texts = (key: string, data?: Record<string, unknown>) => [
      fr.t(key, data),
      en.t(key, data),
    ]
    for (const [key, data, expected] of [
      ['routine.title', {}, ['À faire', 'To do']],
      ['routine.plan', {}, ['Prévoir', 'Plan']],
      ['routine.tabs.planned', {}, ['Prévu', 'Planned']],
      ['routine.tabs.routine', {}, ['Routine', 'Routine']],
      ['routine.form.once', {}, ['Une fois', 'Once']],
      ['routine.form.regularly', {}, ['Régulièrement', 'Regularly']],
      ['routine.row.done', {}, ['Fait', 'Done']],
      ['routine.row.drop', {}, ['Renoncer', 'Drop']],
      ['routine.row.no_date', {}, ['Sans date', 'No date']],
      ['routine.marks.today', {}, ["Aujourd'hui", 'Today']],
      ['routine.marks.upcoming', { days: 1 }, ['Demain', 'Tomorrow']],
      ['routine.marks.upcoming', { days: 3 }, ['Dans 3 jours', 'In 3 days']],
      ['routine.marks.overdue', { days: 1 }, ["En retard d'un jour", 'One day overdue']],
      ['routine.marks.overdue', { days: 4 }, ['En retard de 4 jours', '4 days overdue']],
      ['routine.home.see', {}, ['Voir', 'See']],
      ['routine.completes.label', {}, ['Réalise', 'Completes']],
      ['navigation.agenda', {}, ['Agenda', 'Agenda']],
      ['navigation.home', {}, ['Accueil', 'Home']],
      ['navigation.choose_vivarium', {}, ['Choisir un bac', 'Choose a tank']],
      [
        'routine.agenda.projection',
        {},
        ['reviendra, si la précédente est faite', 'will come back, if the previous one is done'],
      ],
      ['routine.agenda.overdue', {}, ['En retard', 'Overdue']],
      ['routine.agenda.later_hint', {}, ['prochaine date seulement', 'next date only']],
      ['routine.agenda.week', {}, ['7 prochains jours', 'Next 7 days']],
      ['routine.agenda.later', {}, ['Plus tard', 'Later']],
      ['routine.agenda.undated', {}, ['Sans date', 'No date']],
      ['routine.agenda.empty_title', {}, ['Rien de prévu', 'Nothing planned']],
      ['routine.home.overdue', { count: 3, days: 41 }, ['3 en retard · 41 j', '3 overdue · 41 d']],
      ['routine.home.today', { count: 1 }, ["1 aujourd'hui", '1 today']],
      ['routine.marks.late', { days: 41 }, ['retard 41 j', '41 d overdue']],
      ['routine.dashboard.nothing_due', {}, ["Rien à faire aujourd'hui", 'Nothing to do today']],
      ['routine.dashboard.see_all', {}, ['Tout voir', 'See all']],
      ['routine.row.stale_in', { days: 1 }, ['Périmée demain', 'Stale tomorrow']],
      ['routine.row.stale_in', { days: 3 }, ['Périmée dans 3 jours', 'Stale in 3 days']],
      ['routine.row.never', {}, ['Dernière fois : jamais', 'Last time: never']],
      ['routine.form.starts_on', {}, ['À partir du', 'From']],
      ['routine.form.ends_on', {}, ["Jusqu'au", 'Until']],
      ['routine.form.instructions', {}, ['Consignes', 'Instructions']],
      [
        'routine.form.comment_hint',
        {},
        ["Repris dans l'entrée du journal.", 'Copied into the log entry.'],
      ],
      [
        'routine.form.instructions_hint',
        {},
        [
          'Affichées sur la tâche, jamais copiées dans le journal.',
          'Shown with the task, never copied into the log.',
        ],
      ],
      ['routine.routine.ended', {}, ['Terminées', 'Ended']],
      ['routine.row.ended_on', { date: '1' }, ['Terminée le 1', 'Ended on 1']],
      ['routine.ranks.1', {}, ['premier', 'first']],
      ['routine.ranks.-1', {}, ['dernier', 'last']],
      ['routine.form.units.week', { count: 1 }, ['semaine', 'week']],
      ['routine.form.units.week', { count: 2 }, ['semaines', 'weeks']],
      [
        'routine.confirm.drop_title',
        {},
        ['Renoncer à cette entrée prévue ?', 'Drop this planned entry?'],
      ],
      [
        'routine.notifications.task_created',
        {},
        ['Tâche ajoutée à la routine.', 'Task added to the routine.'],
      ],
      [
        'routine.notifications.planned_dropped',
        {},
        ['Entrée prévue abandonnée.', 'Planned entry dropped.'],
      ],
    ] as const) {
      assert.deepEqual(texts(key, data), [...expected], `${key} ${JSON.stringify(data)}`)
    }

    const summaries = (
      rule: Partial<Recurrence>,
      period: { startsOn: string; endsOn: string } | null = null
    ) => [fr, en].map((i18n) => recurrenceSummary(recurrence(rule), period, i18n))
    assert.deepEqual(summaries({}), ['Tous les jours', 'Every day'])
    assert.deepEqual(summaries({ interval: 3 }), ['Tous les 3 jours', 'Every 3 days'])
    assert.deepEqual(summaries({ frequency: 'week', weekdays: [5, 2] }), [
      'Chaque mardi et vendredi',
      'Every Tuesday and Friday',
    ])
    assert.deepEqual(summaries({ frequency: 'month', interval: 2, monthDay: 1 }), [
      'Tous les 2 mois, le 1er',
      'Every 2 months, on the 1st',
    ])
    assert.deepEqual(summaries({ frequency: 'month', weekdays: [7], monthWeek: -1 }), [
      'Chaque mois, le dernier dimanche',
      'Every month, on the last Sunday',
    ])
    assert.deepEqual(summaries({}, { startsOn: '2026-12-10', endsOn: '2026-12-14' }), [
      'Tous les jours, du 10 au 14 décembre',
      'Every day, from December 10 to 14',
    ])

    /**
     * As a user of each language gets them: the page rendered by the
     * server (SSR) and the notification.
     */
    const seen: Record<string, { page: string; notification: string }> = {}
    for (const locale of ['fr', 'en'] as const) {
      const user = await UserFactory.merge({ locale }).create()
      const { vivarium } = await vivariumWithLog({}, user)
      await storePlanned(vivarium, { category: 'pruning' }, '2026-12-06')
      await storeTask(
        vivarium,
        { category: 'maintenance', task: 'Filter' },
        { frequency: 'week', weekdays: [7], startsOn: '2026-12-09' }
      )
      const saved = await sendForm(client, user, 'post', tasksUrl(vivarium), {
        category: 'pruning',
        frequency: 'day',
        interval: 2,
        startsOn: '2026-12-10',
      })
      seen[locale] = {
        page: pageText(await client.get(todoUrl(vivarium)).loginAs(user)),
        notification: String(saved.flashMessage('notification')?.message),
      }
    }
    assert.include(seen.fr.page, 'En retard de 3 jours')
    assert.include(seen.fr.page, 'Dimanche 13 décembre')
    assert.include(seen.fr.page, 'Demain')
    assert.include(seen.en.page, '3 days overdue')
    assert.include(seen.en.page, 'Sunday, December 13')
    assert.include(seen.en.page, 'Tomorrow')
    assert.equal(seen.fr.notification, 'Tâche ajoutée à la routine.')
    assert.equal(seen.en.notification, 'Task added to the routine.')
  })
})
