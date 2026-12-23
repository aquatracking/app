import { test } from '@japa/runner'
import Measure from '#models/measure'
import testUtils from '@adonisjs/core/services/test_utils'
import { storeMeasures, vivariumTracking } from '#tests/helpers/measures'
import { UserFactory } from '#database/factories/user_factory'
import { activityProps, itemsOf } from '#tests/helpers/activity'

test.group('Display of the readings', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('MEA-15 the same measure shows at the local time of each time zone, its instant unchanged', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['ph'])
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { ph: 7 })
    const editUrl = `/vivariums/${vivarium.id}/readings/2026-01-15T17:00:00Z/edit`

    const localTimes = []
    for (const timezone of ['Europe/Paris', 'America/Montreal']) {
      user.timezone = timezone
      await user.save()
      const response = await client.get(editUrl).withInertia().loginAs(user)
      const props = response.inertiaProps as {
        editedReading: { measuredAt: string; localMeasuredAt: string }
      }
      assert.equal(props.editedReading.measuredAt, '2026-01-15T17:00:00Z')
      localTimes.push(props.editedReading.localMeasuredAt)
    }

    assert.deepEqual(localTimes, ['2026-01-15T18:00', '2026-01-15T12:00'])
    const measure = await Measure.findByOrFail('vivarium_id', vivarium.id)
    assert.equal(measure.measuredAt.toUTC().toISO(), '2026-01-15T17:00:00.000Z')
  })

  test('MEA-16 values are given as entered', async ({ client, assert }) => {
    const owner = await UserFactory.merge({ locale: 'fr' }).create()
    const { user, vivarium } = await vivariumTracking(['no3', 'ph'], owner)
    await storeMeasures(vivarium, '2026-01-15T17:00:00Z', { no3: 10, ph: 7.25 })

    const { days } = await activityProps(client, user, vivarium)
    const [reading] = itemsOf(days, 'reading')
    assert.deepEqual(
      reading.measures.map(({ value, measureType }) => [
        measureType.code,
        value,
        measureType.decimals,
      ]),
      [
        ['ph', 7.25, 2],
        ['no3', 10, 1],
      ]
    )
  })
})
