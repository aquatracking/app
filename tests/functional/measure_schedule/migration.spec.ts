import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { randomUUID } from 'node:crypto'
import { readdir } from 'node:fs/promises'
import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import ace from '@adonisjs/core/services/ace'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { VivariumFactory } from '#database/factories/vivarium_factory'
import { schedulesOf } from '#tests/helpers/schedule'

/**
 * The migration that adds the schedule to the tracked measures
 * (docs/features/14-measure-schedule.md). It is cancelled and replayed
 * out of any global transaction (docs/architecture.md): the database is
 * emptied by truncation.
 */

const MIGRATION = '1796666388736_add_schedule_to_tracked_measures_table'
const DURATIONS = ['measure_every_days', 'stale_after_days']

/**
 * Runs a migration command without regenerating "database/schema.ts".
 */
async function migration(command: 'run' | 'rollback', args: string[] = []) {
  const { exitCode, error } = await ace.exec(`migration:${command}`, [
    '--compact-output',
    '--no-schema-generate',
    ...args,
  ])
  if (exitCode) {
    throw error ?? new Error(`migration:${command} failed`)
  }
}

/**
 * Number of migrations from this one to the last one.
 */
async function migrationsSince() {
  const files = await readdir(app.migrationsPath())
  const names = files.map((file) => file.replace(/\.ts$/, '')).sort()
  return names.length - names.indexOf(MIGRATION)
}

async function scheduleColumns() {
  const { rows } = await db.rawQuery(
    `select column_name from information_schema.columns
      where table_name = 'tracked_measures' and column_name = any(?)
      order by column_name`,
    [DURATIONS]
  )
  return (rows as { column_name: string }[]).map((row) => row.column_name)
}

/**
 * Tracks types on a vivarium by SQL, as before the migration: the model
 * knows the columns it adds.
 */
async function trackBySql(vivarium: Vivarium, codes: string[]) {
  for (const [position, code] of codes.entries()) {
    await db.rawQuery(
      `insert into tracked_measures (id, vivarium_id, measure_type_id, position, created_at, updated_at)
        select ?, ?, id, ?, now(), now() from measure_types where code = ?`,
      [randomUUID(), vivarium.id, position, code]
    )
  }
}

/**
 * The table of docs/features/14-measure-schedule.md, type by type: the
 * migration carries its own copy of it, which no other test reads.
 */
const MIGRATED: Record<string, [number | null, number | null]> = {
  temperature: [1, 2],
  humidity: [1, 2],
  no3: [7, 14],
  salinity: [7, 14],
  specific_gravity: [7, 14],
  conductivity: [7, 14],
  ph: [14, 30],
  kh: [14, 30],
  po4: [14, 30],
  ca: [14, 30],
  mg: [14, 30],
  gh: [30, 60],
  no2: [30, 60],
  nh3: [30, 60],
  fe: [30, 60],
  co2: [30, 60],
  illuminance: [null, null],
}

test.group('Measure schedule: migration', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => testUtils.db().seed())
  /**
   * Whatever the result, the other tests find every migration run.
   */
  group.each.teardown(() => migration('run'))
  group.teardown(() => testUtils.db().seed())

  test('SCH-10 the migration gives the tracked measures that exist the default schedule of their type, and its rollback removes both columns', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const inService = await VivariumFactory.merge({ userId: user.id }).create()
    const archived = await VivariumFactory.merge({
      userId: user.id,
      archivedAt: DateTime.now(),
    }).create()
    assert.deepEqual(await scheduleColumns(), DURATIONS)

    await migration('rollback', [`--step=${await migrationsSince()}`])
    assert.deepEqual(await scheduleColumns(), [])

    await trackBySql(inService, Object.keys(MIGRATED))
    await trackBySql(archived, ['humidity', 'kh', 'no2', 'illuminance'])
    await migration('run')

    assert.deepEqual(await scheduleColumns(), DURATIONS)
    assert.deepEqual(await schedulesOf(inService), MIGRATED)
    assert.deepEqual(await schedulesOf(archived), {
      humidity: [1, 2],
      kh: [14, 30],
      no2: [30, 60],
      illuminance: [null, null],
    })
  })
})
