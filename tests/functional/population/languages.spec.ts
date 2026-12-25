import { readFile } from 'node:fs/promises'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import limiter from '@adonisjs/limiter/services/main'
import i18nManager from '@adonisjs/i18n/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { postEntry, vivariumWithLog } from '#tests/helpers/log'
import { renderedPage, textOf } from '#tests/helpers/responses'
import {
  movementForm,
  newInhabitant,
  populationUrl,
  postInhabitant,
  storeInhabitant,
  storeMovement,
} from '#tests/helpers/population'

/**
 * Texts of the population in both languages
 * (docs/features/17-population.md, "Langues").
 */

/**
 * The keys of a group of messages, flattened: "kinds.fauna", …
 */
function keysOf(messages: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? keysOf(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`]
  )
}

test.group('Population: languages', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('POP-39 the labels, movements, refusals and notifications of the population exist in fr and en, and agree in number', async ({
    client,
    assert,
  }) => {
    const fr = i18nManager.locale('fr')
    const en = i18nManager.locale('en')
    const messages = async (locale: string) =>
      JSON.parse(await readFile(app.makePath(`resources/lang/${locale}/population.json`), 'utf8'))
    assert.deepEqual(keysOf(await messages('fr')).sort(), keysOf(await messages('en')).sort())

    const texts = (key: string, data?: Record<string, unknown>) => [
      fr.t(key, data),
      en.t(key, data),
    ]
    for (const [key, data, expected] of [
      ['population.title', {}, ['Population', 'Population']],
      ['log.categories.inhabitants', {}, ['Habitants', 'Inhabitants']],
      ['population.new', {}, ['Nouvel habitant', 'New inhabitant']],
      ['population.kinds.fauna', {}, ['Faune', 'Fauna']],
      ['population.kinds.flora', {}, ['Flore', 'Flora']],
      ['population.not_counted', {}, ['Non compté', 'Not counted']],
      ['population.former', { count: 2 }, ['Anciens habitants (2)', 'Former inhabitants (2)']],
      ['population.former_group', {}, ['Anciens habitants', 'Former inhabitants']],
      [
        'population.former_without_entries',
        {},
        ['Ancien habitant · aucune entrée', 'Former inhabitant · no entries'],
      ],
      ['population.left_on', { date: '1' }, ['Parti le 1', 'Left on 1']],
      ['population.since', { date: '1' }, ['Depuis le 1', 'Since 1']],
      ['population.no_entries', {}, ['Aucune entrée', 'No entries']],
      ['population.already_present', {}, ['Déjà présent', 'Already present']],
      ['population.movements.arrival', {}, ['Arrivée', 'Arrival']],
      ['population.movements.birth', {}, ['Naissance', 'Birth']],
      ['population.movements.death', {}, ['Mort', 'Death']],
      ['population.movements.removal', {}, ['Retrait', 'Removal']],
      ['population.movements.census', {}, ['Comptage', 'Count']],
      ['population.all', {}, ['tout', 'all']],
      ['population.planned', {}, ['Prévu', 'Planned']],
      ['population.difference', { difference: '+2' }, [`écart\u00a0+2`, `difference\u00a0+2`]],
      ['population.currently', { count: 12 }, ['Actuellement : 12', 'Currently: 12']],
      ['population.description', { count: 1 }, ['1 habitant', '1 inhabitant']],
      ['population.description', { count: 3 }, ['3 habitants', '3 inhabitants']],
      [
        'population.individuals',
        { count: 1, date: '1' },
        ['individu · depuis le 1', 'individual · since 1'],
      ],
      [
        'population.individuals',
        { count: 3, date: '1' },
        ['individus · depuis le 1', 'individuals · since 1'],
      ],
      [
        'errors.E_POPULATION_NEGATIVE',
        { count: 1 },
        ["Il n'y a que 1 individu à ce moment-là", 'There is only 1 individual at that time'],
      ],
      [
        'errors.E_POPULATION_NEGATIVE',
        { count: 3 },
        ["Il n'y a que 3 individus à ce moment-là", 'There are only 3 individuals at that time'],
      ],
      [
        'errors.E_INHABITANT_BIRTH_FLORA',
        {},
        [
          'Une plante ne naît pas : notez ses boutures par un comptage',
          'A plant is not born: record its cuttings with a count',
        ],
      ],
      [
        'population.actions.delete_title',
        {},
        ['Supprimer cet habitant ?', 'Delete this inhabitant?'],
      ],
      ['population.notifications.created', {}, ['Habitant ajouté.', 'Inhabitant added.']],
      ['population.notifications.updated', {}, ['Fiche modifiée.', 'Card edited.']],
      ['population.notifications.deleted', {}, ['Habitant supprimé.', 'Inhabitant deleted.']],
    ] as const) {
      assert.deepEqual(texts(key, data), [...expected], `${key} ${JSON.stringify(data)}`)
    }
    for (const key of [
      'E_INHABITANT_NOT_FOUND',
      'E_INHABITANT_NAME_TAKEN',
      'E_INHABITANT_QUANTITY_REQUIRED',
      'E_POPULATION_NEGATIVE_LATER',
      'E_POPULATION_EMPTY',
      'E_POPULATION_EMPTY_LATER',
      'E_POPULATION_FIRST_WITHOUT_QUANTITY',
      'E_INHABITANT_UNCOUNTED_ENTRIES',
      'E_INHABITANT_HAS_ENTRIES',
      'E_INHABITANT_DESIGNATED',
    ]) {
      const [inFrench, inEnglish] = texts(`errors.${key}`, { date: '1', count: 2 })
      assert.notInclude(inFrench, 'errors.', key)
      assert.notInclude(inEnglish, 'errors.', key)
      assert.notEqual(inFrench, inEnglish, key)
    }

    /**
     * As a user of each language gets them: the page rendered by the
     * server (SSR), a refusal and the notification.
     */
    const seen: Record<string, { page: string; refusal: unknown; notification: string }> = {}
    for (const locale of ['fr', 'en'] as const) {
      const user = await UserFactory.merge({ locale }).create()
      const { vivarium } = await vivariumWithLog({}, user)
      const inhabitant = await storeInhabitant(vivarium, { species: 'Neon tetra' })
      await storeMovement(inhabitant, '2026-01-10T18:00:00Z', 'arrival', 1)
      const created = await postInhabitant(
        client,
        user,
        vivarium,
        newInhabitant({ species: 'Guppy', quantity: '3' })
      )
      const refused = await postEntry(client, user, vivarium, movementForm(inhabitant, 'death', 2))
      seen[locale] = {
        page: textOf(renderedPage(await client.get(populationUrl(vivarium)).loginAs(user))),
        refusal: refused.flashMessages(),
        notification: String(created.flashMessage('notification')?.message),
      }
    }
    assert.include(seen.fr.page, '2 habitants')
    assert.include(seen.en.page, '2 inhabitants')
    assert.include(seen.fr.page, 'Faune')
    assert.include(seen.en.page, 'Fauna')
    assert.include(JSON.stringify(seen.fr.refusal), "Il n'y a que 1 individu à ce moment-là")
    assert.include(JSON.stringify(seen.en.refusal), 'There is only 1 individual at that time')
    assert.equal(seen.fr.notification, 'Habitant ajouté.')
    assert.equal(seen.en.notification, 'Inhabitant added.')
  })
})
