import { test } from '@japa/runner'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime } from 'luxon'
import { callTool, connectApp, listTools } from '#tests/helpers/assistants'
import { vivariumTracking } from '#tests/helpers/measures'
import { createDevice, sendMeasures } from '#tests/helpers/devices'

test.group('Assistants and sensors', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('SNS-26 get_vivarium lists the sensors without token, and no tool changes them', async ({
    client,
    assert,
  }) => {
    const { user, vivarium } = await vivariumTracking(['temperature'])
    const { token: deviceToken } = await createDevice(vivarium, 'Thermometer')
    const { device: old } = await createDevice(vivarium, 'Old probe')
    await old.merge({ disabledAt: DateTime.now() }).save()
    await sendMeasures(client, deviceToken, {
      measures: [
        { type: 'temperature', value: 25 },
        { type: 'humidity', value: 80 },
      ],
    })
    const { token } = await connectApp(user)

    const { data, text } = await callTool(client, token, 'get_vivarium', {
      vivariumId: vivarium.id,
    })

    assert.lengthOf(data.devices, 2)
    const [active, disabled] = data.devices
    assert.equal(active.name, 'Thermometer')
    assert.isFalse(active.disabled)
    assert.equal(active.lastSend.status, 'partial')
    assert.deepEqual(active.lastSend.rejections, [
      {
        code: 'humidity',
        reason: 'not_tracked',
        message: 'The parameter Humidity is not tracked on this tank.',
      },
    ])
    assert.deepEqual(disabled, { name: 'Old probe', disabled: true, lastSend: null })
    assert.notInclude(text, deviceToken)
    assert.notInclude(text, 'aqd_')
    assert.notMatch(text, /hash/i)

    const tools = await listTools(client, token)
    assert.isEmpty(tools.filter((name) => /device|sensor|delete/i.test(name)))
  })
})
