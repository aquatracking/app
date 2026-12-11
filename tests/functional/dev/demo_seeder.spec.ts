import { test } from '@japa/runner'
import User from '#models/user'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import DemoSeeder, {
  DEMO_EMAIL,
  DEMO_MEMBER_EMAIL,
  DEMO_PASSWORD,
} from '#database/seeders/demo_seeder'

/**
 * The demo data follows the schema and the rules of the application: the
 * pages that read it open.
 */
test.group('Demo data', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('the demo accounts sign in and open their tanks', async ({ client, assert }) => {
    await new DemoSeeder(db.connection()).run()

    const admin = await User.verifyCredentials(DEMO_EMAIL, DEMO_PASSWORD)
    const member = await User.verifyCredentials(DEMO_MEMBER_EMAIL, DEMO_PASSWORD)
    assert.isTrue(admin.isAdmin)
    assert.isFalse(member.isAdmin)

    const vivariums = await db.from('vivariums').select('id')
    assert.lengthOf(vivariums, 5)
    for (const path of ['/', '/agenda', ...vivariums.map(({ id }) => `/vivariums/${id}`)]) {
      const response = await client.get(path).loginAs(admin).redirects(0)
      response.assertStatus(200)
    }
  })

  test('a database with a user is left untouched', async ({ assert }) => {
    await User.create({ firstName: 'Ada', email: 'ada@example.com', password: 'secret-password' })

    await new DemoSeeder(db.connection()).run()

    assert.lengthOf(await User.all(), 1)
    assert.isEmpty(await db.from('vivariums'))
  })
})
