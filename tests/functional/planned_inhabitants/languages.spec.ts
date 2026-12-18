import { test } from '@japa/runner'
import i18nManager from '@adonisjs/i18n/services/main'

/**
 * Texts of planned inhabitants in both languages
 * (docs/features/18-planned-inhabitants.md, "Langues").
 */
test.group('Planned inhabitants: languages', () => {
  test('PLI-25 the modes, the fields, the planned state, the remaining quantity, the warning of a drop and the refusals exist in fr and en, and agree in number', async ({
    assert,
  }) => {
    const fr = i18nManager.locale('fr')
    const en = i18nManager.locale('en')
    const texts = (key: string, data?: Record<string, unknown>) => [
      fr.t(key, data),
      en.t(key, data),
    ]

    for (const [key, data, expected] of [
      ['population.modes.add', {}, ['Ajouter', 'Add']],
      ['population.modes.plan', {}, ['Prévoir', 'Plan']],
      ['population.form.how_planned', {}, ['Comment va-t-il arriver ?', 'How will it arrive?']],
      ['population.form.due_on', {}, ['Date prévue', 'Planned date']],
      ['population.entry_form.planned_group', {}, ['Prévus', 'Planned']],
      [
        'population.entry_form.planned_option',
        { name: 'Néon' },
        ['Néon · prévu', 'Néon · planned'],
      ],
      ['population.not_arrived', {}, ['Pas encore arrivé', 'Not arrived yet']],
      ['population.not_born', {}, ['Pas encore né', 'Not born yet']],
      [
        'population.notifications.remaining_planned',
        { entry: 'OK.', count: 1 },
        ['OK. 1 reste prévu.', 'OK. 1 remains planned.'],
      ],
      [
        'population.notifications.remaining_planned',
        { entry: 'OK.', count: 4 },
        ['OK. 4 restent prévus.', 'OK. 4 remain planned.'],
      ],
      ['population.planned_count', { count: 1 }, ['1 prévu', '1 planned']],
      ['population.planned_count', { count: 4 }, ['4 prévus', '4 planned']],
      [
        'population.planned_on',
        { movement: 'Arrivée', date: 'jeudi 24 décembre' },
        ['Arrivée jeudi 24 décembre', 'Arrivée jeudi 24 décembre'],
      ],
      [
        'population.planned_undated',
        { movement: 'Arrivée' },
        ['Arrivée sans date', 'Arrivée, no date'],
      ],
      [
        'population.drop_deletes',
        { name: 'Néon' },
        ['La fiche de Néon sera aussi supprimée', 'The card of Néon will be deleted too'],
      ],
    ] as const) {
      assert.deepEqual(texts(key, data), [...expected], `${key} ${JSON.stringify(data)}`)
    }

    for (const key of [
      'errors.E_INHABITANT_NOT_ARRIVED_PLAN',
      'errors.E_INHABITANT_NOT_ARRIVED',
      'errors.E_PLANNED_INHABITANT_FIXED',
      'assistant.errors.planned_occurred_at',
      'assistant.errors.not_planned_fields',
    ]) {
      const [inFrench, inEnglish] = texts(key)
      assert.notInclude(inFrench, key, key)
      assert.notInclude(inEnglish, key, key)
      assert.notEqual(inFrench, inEnglish, key)
    }
  })
})
