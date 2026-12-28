import { test } from '@japa/runner'
import { DateTime, Settings } from 'luxon'
import User from '#models/user'
import Device from '#models/device'
import Measure from '#models/measure'
import LogEntry from '#models/log_entry'
import PlannedEntry from '#models/planned_entry'
import Photo from '#models/photo'
import Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import drive from '@adonisjs/drive/services/main'
import { VivariumMemberService } from '#services/vivarium_member_service'
import testUtils from '@adonisjs/core/services/test_utils'
import { activityProps, itemsOf } from '#tests/helpers/activity'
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
  group.each.setup(() => {
    drive.fake('vivariums')
    return () => drive.restore('vivariums')
  })

  test('the demo accounts sign in and open their pages', async ({ client, assert }) => {
    await new DemoSeeder(db.connection()).run()

    const admin = await User.verifyCredentials(DEMO_EMAIL, DEMO_PASSWORD)
    const member = await User.verifyCredentials(DEMO_MEMBER_EMAIL, DEMO_PASSWORD)
    assert.isTrue(admin.isAdmin)
    assert.isFalse(member.isAdmin)

    for (const user of [admin, member]) {
      const vivariums = await Vivarium.query().withScopes((scopes) => scopes.accessibleBy(user))
      assert.lengthOf(vivariums, user.isAdmin ? 5 : 2)
      const paths = vivariums.flatMap(({ id }) =>
        ['', '/activity', '/todo', '/photos', '/charts/temperature', '/devices', '/members'].map(
          (page) => `/vivariums/${id}${page}`
        )
      )
      for (const path of ['/', '/agenda', '/vivariums/archived', ...paths]) {
        const response = await client.get(path).loginAs(user).redirects(0)
        assert.equal(response.status(), 200, `${user.email} on ${path}`)
      }
    }
  })

  test('it fills a database on the days that follow the change to summer time', async ({
    assert,
    cleanup,
  }) => {
    cleanup(() => {
      Settings.now = () => Date.now()
    })
    Settings.now = () => Date.parse('2027-03-30T10:00:00Z')

    await new DemoSeeder(db.connection()).run()

    assert.lengthOf(await db.from('vivariums'), 5)
  })

  test('a run that fails leaves a database that the next one fills', async ({
    assert,
    cleanup,
  }) => {
    /**
     * The members are the last thing added: the photos have their files.
     */
    const { add } = VivariumMemberService.prototype
    cleanup(() => {
      VivariumMemberService.prototype.add = add
    })
    VivariumMemberService.prototype.add = () => Promise.reject(new Error('Interrupted'))

    await assert.rejects(() => new DemoSeeder(db.connection()).run(), 'Interrupted')
    assert.isEmpty(await User.all())
    assert.isEmpty(await db.from('vivariums'))
    const { objects } = await drive.use('vivariums').listAll()
    assert.isEmpty([...objects])

    VivariumMemberService.prototype.add = add
    await new DemoSeeder(db.connection()).run()
    assert.lengthOf(await db.from('vivariums'), 5)
  })

  test('the routine has something late, for today, for later and without a date', async ({
    assert,
  }) => {
    await new DemoSeeder(db.connection()).run()

    const today = DateTime.now().setZone('Europe/Paris').toISODate()!
    const entries = await PlannedEntry.all()
    const dates = entries.map(({ dueOn }) => dueOn?.toISODate() ?? null)
    assert.isTrue(dates.some((date) => date !== null && date < today))
    assert.include(dates, today)
    assert.isTrue(dates.some((date) => date !== null && date > today))
    assert.isTrue(dates.includes(null))
  })

  test('the sensor has sent its last measure', async ({ assert }) => {
    await new DemoSeeder(db.connection()).run()

    const device = await Device.firstOrFail()
    const last = await Measure.query()
      .where('device_id', device.id)
      .orderBy('measured_at', 'desc')
      .firstOrFail()
    assert.equal(device.lastSentAt!.toMillis(), last.measuredAt.toMillis())
    assert.equal(device.lastStatus, 'accepted')
  })

  test('the activity has notes on readings, and days of a sensor with few and with many measures, one out of its limits', async ({
    client,
    assert,
  }) => {
    await new DemoSeeder(db.connection()).run()
    const owner = await User.findByOrFail('email', DEMO_EMAIL)

    const orphans = await db
      .from('reading_notes as n')
      .whereNotExists((query) =>
        query
          .from('measures as m')
          .whereColumn('m.vivarium_id', 'n.vivarium_id')
          .whereColumn('m.measured_at', 'n.measured_at')
          .where('m.source', 'manual')
      )
    assert.isEmpty(orphans)
    assert.isNotEmpty(await db.from('reading_notes'))

    const { vivariumId } = await Device.firstOrFail()
    const vivarium = await Vivarium.findOrFail(vivariumId)
    const { days } = await activityProps(client, owner, vivarium, { tab: 'devices' })
    const lines = itemsOf(days, 'device')
    assert.isTrue(lines.some(({ count }) => count <= 60))
    assert.isTrue(lines.some(({ count }) => count > 60))
    assert.isTrue(lines.some(({ status, bound }) => status === 'alert' && bound === 'max'))
  })

  test('the photos have their files, several months, both authors, a hidden one, a framed cover and a vivarium without any cover', async ({
    assert,
  }) => {
    await new DemoSeeder(db.connection()).run()

    const photos = await Photo.query().orderBy('id')
    for (const photo of photos) {
      assert.isTrue(await drive.use('vivariums').exists(photo.imagePath))
      assert.isTrue(await drive.use('vivariums').exists(photo.thumbnailPath))
    }
    const cover = photos.find(({ isCover, framing }) => isCover && framing)!
    const planted = photos.filter(({ vivariumId }) => vivariumId === cover.vivariumId)
    assert.isAtLeast(new Set(planted.map(({ takenOn }) => takenOn.toFormat('yyyy-MM'))).size, 4)
    assert.equal(new Set(planted.map(({ authorId }) => authorId)).size, 2)
    assert.lengthOf(
      planted.filter(({ inGallery, logEntryId }) => !inGallery && !logEntryId),
      1
    )
    const covered = new Set(photos.filter(({ isCover }) => isCover).map((p) => p.vivariumId))
    assert.equal(new Set(photos.map(({ vivariumId }) => vivariumId)).size, covered.size + 1)
  })

  test('entries of the log have one photo, more than four, and one in the gallery', async ({
    assert,
  }) => {
    await new DemoSeeder(db.connection()).run()

    const entries = await LogEntry.query().has('photos').preload('photos')
    const counts = entries.map(({ photos }) => photos.length).sort()
    assert.deepEqual(counts, [1, 1, 6])
    const inGallery = entries.filter(({ photos }) => photos.some((photo) => photo.inGallery))
    assert.lengthOf(inGallery, 1)
    assert.lengthOf(inGallery[0].photos, 1)
  })

  test('a database with a user is left untouched', async ({ assert }) => {
    await User.create({ firstName: 'Ada', email: 'ada@example.com', password: 'secret-password' })

    await new DemoSeeder(db.connection()).run()

    assert.lengthOf(await User.all(), 1)
    assert.isEmpty(await db.from('vivariums'))
  })
})
