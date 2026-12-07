import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import i18nManager from '@adonisjs/i18n/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { MEASURE_TYPES } from '#catalog/measure_types'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import {
  authorizeQuery,
  callTool,
  CLIENT_ID,
  clientDocument,
  connectApp,
  pkce,
  restoreClients,
  serveClients,
} from '#tests/helpers/assistants'
import { freezeNow, unfreezeNow } from '#tests/helpers/devices'
import {
  before,
  saveRangesAndSchedule,
  setSchedule,
  trackedMeasureOf,
  trackedMeasuresPage,
} from '#tests/helpers/schedule'

/**
 * Texts of the schedule in both languages
 * (docs/features/14-measure-schedule.md).
 */

const NOW = '2026-06-15T12:00:00Z'
const LOCALES = ['fr', 'en'] as const

test.group('Measure schedule: languages', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => freezeNow(NOW))
  group.each.teardown(() => unfreezeNow())
  group.each.setup(() => serveClients({ [CLIENT_ID]: clientDocument() }))
  group.each.teardown(() => restoreClients())

  test('SCH-31 the short labels of the types and the texts of the schedule exist in fr and en, and agree in number', async ({
    client,
    assert,
  }) => {
    const fr = i18nManager.locale('fr')
    const en = i18nManager.locale('en')

    for (const { code } of MEASURE_TYPES) {
      for (const i18n of [fr, en]) {
        const key = `measure_types.${code}.short`
        assert.isTrue(i18n.hasMessage(key), `${i18n.locale} ${key}`)
        assert.isNotEmpty(i18n.t(key))
      }
    }
    assert.equal(fr.t('measure_types.no3.short'), 'NO₃')
    assert.equal(en.t('measure_types.temperature.short'), 'Temperature')

    const texts = (key: string, data?: Record<string, unknown>) => [
      fr.t(key, data),
      en.t(key, data),
    ]
    for (const [key, data, expected] of [
      ['schedule.status.due', {}, ['À mesurer', 'Due']],
      ['schedule.status.stale', {}, ['Périmée', 'Stale']],
      ['schedule.todo.title', {}, ['À faire', 'To do']],
      ['schedule.todo.stale', { types: 'NO₃' }, ['périmées\u00a0: NO₃', 'stale: NO₃']],
      ['schedule.todo.due', { types: 'pH' }, ['à mesurer\u00a0: pH', 'due: pH']],
      ['log.reading', {}, ['Relevé', 'Reading']],
      ['target_ranges.edit', {}, ['Plages et rythme', 'Ranges and schedule']],
      ['schedule.dialog.title', {}, ['Rythme et péremption', 'Schedule']],
      ['schedule.dialog.every', {}, ['À mesurer tous les', 'Measure every']],
      ['schedule.dialog.stale', {}, ['Périmée après', 'Stale after']],
      ['schedule.dialog.days', {}, ['jours', 'days']],
      ['schedule.dialog.defaults', {}, ['Durées par défaut', 'Default schedule']],
      ['schedule.summary.every', { days: 1 }, ['tous les jours', 'every day']],
      ['schedule.summary.every', { days: 7 }, ['tous les 7 jours', 'every 7 days']],
      ['schedule.summary.stale', { days: 1 }, ['périmée après 1 jour', 'stale after 1 day']],
      ['schedule.summary.stale', { days: 14 }, ['périmée après 14 jours', 'stale after 14 days']],
      ['schedule.counts.stale', { count: 1 }, ['1 périmée', '1 stale']],
      ['schedule.counts.stale', { count: 2 }, ['2 périmées', '2 stale']],
      ['schedule.counts.due', { count: 3 }, ['3 à mesurer', '3 due']],
      [
        'assistant.errors.no_bound_or_duration',
        {},
        [
          'Indiquez au moins une borne ou une durée à modifier.',
          'Provide at least one bound or duration to change.',
        ],
      ],
    ] as const) {
      assert.deepEqual(texts(key, data), [...expected], key)
    }

    /**
     * As a user of each language gets them: the pages rendered by the
     * server (SSR), the notification and the refusal of the tool.
     */
    const seen: Record<string, Record<string, string>> = {}
    for (const locale of LOCALES) {
      const user = await UserFactory.merge({ locale }).create()
      const { vivarium } = await vivariumTracking(['temperature', 'no3', 'ph'], user)
      await storeMeasures(vivarium, before(NOW, { days: 20 }), { temperature: 25, no3: 10, ph: 7 })
      await setSchedule(vivarium, 'temperature', { measureEveryDays: 1, staleAfterDays: 1 })
      const no3 = await trackedMeasureOf(vivarium, 'no3')
      const saved = await saveRangesAndSchedule(client, user, vivarium, no3.id, {
        measureEveryDays: '7',
        staleAfterDays: '14',
      })
      const { token } = await connectApp(user)
      const refused = await callTool(client, token, 'set_target_range', {
        vivariumId: vivarium.id,
        type: 'no3',
      })
      const consent = await client
        .get('/oauth/authorize')
        .qs(authorizeQuery(pkce().challenge))
        .loginAs(user)
      consent.assertStatus(200)
      seen[locale] = {
        home: textOf(renderedPage(await client.get('/').loginAs(user))),
        trackedMeasures: textOf(
          renderedPage(await client.get(trackedMeasuresPage(vivarium)).loginAs(user))
        ),
        dashboard: textOf(
          renderedPage(await client.get(`/vivariums/${vivarium.id}`).loginAs(user))
        ),
        notification: String(saved.flashMessage('notification')?.message),
        refusal: refused.text,
        consent: textOf(renderedPage(consent)),
      }
    }

    assert.include(seen.fr.home, 'À faire')
    assert.include(seen.fr.home, 'périmées : Température, NO₃ · à mesurer : pH Relevé')
    assert.include(seen.fr.home, '2 périmées')
    assert.include(seen.fr.home, '1 à mesurer')
    assert.include(seen.en.home, 'To do')
    assert.include(seen.en.home, 'stale: Temperature, NO₃ · due: pH Reading')
    assert.include(seen.en.home, '2 stale')
    assert.include(seen.en.home, '1 due')

    assert.include(seen.fr.trackedMeasures, 'tous les jours · périmée après 1 jour')
    assert.include(seen.fr.trackedMeasures, 'tous les 7 jours · périmée après 14 jours')
    assert.include(seen.fr.trackedMeasures, 'Ordre, plages et rythme')
    assert.include(seen.en.trackedMeasures, 'every day · stale after 1 day')
    assert.include(seen.en.trackedMeasures, 'every 7 days · stale after 14 days')
    assert.include(seen.en.trackedMeasures, 'Order, ranges and schedule')

    assert.include(seen.fr.dashboard, 'Périmée')
    assert.include(seen.fr.dashboard, 'À mesurer')
    assert.include(seen.en.dashboard, 'Stale')
    assert.include(seen.en.dashboard, 'Due')

    assert.equal(seen.fr.notification, 'Plages et rythme de Nitrates (NO₃) enregistrés.')
    assert.equal(seen.en.notification, 'Ranges and schedule of Nitrate (NO₃) saved.')
    assert.equal(seen.fr.refusal, 'Indiquez au moins une borne ou une durée à modifier.')
    assert.equal(seen.en.refusal, 'Provide at least one bound or duration to change.')
    assert.include(
      seen.fr.consent,
      'régler les plages cibles, le rythme et la péremption de vos paramètres'
    )
    assert.include(
      seen.en.consent,
      'set the target ranges and the schedule of your parameters: how often to measure them, and when their last value is stale'
    )

    /**
     * The confirmation of a removal that would lose a range or a
     * schedule.
     */
    assert.deepEqual(texts('target_ranges.remove_confirm.description'), [
      'Ses mesures sont conservées, mais ses plages, son rythme et sa péremption seront perdus.',
      'Its measures are kept, but its ranges and its schedule will be lost.',
    ])
  })
})
