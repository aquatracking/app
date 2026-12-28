import { readdir } from 'node:fs/promises'
import ace from '@adonisjs/core/services/ace'
import app from '@adonisjs/core/services/app'

/**
 * Cancels and replays migrations, for their tests. They run out of any
 * global transaction (docs/architecture.md): the database is emptied by
 * truncation.
 */

/**
 * Runs a migration command without regenerating "database/schema.ts".
 */
export async function migration(command: 'run' | 'rollback', args: string[] = []) {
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
 * Cancels a migration, given by its name, and those after it. Whatever
 * their batches: another test may have replayed the last ones alone.
 */
export async function rollbackFrom(name: string) {
  const files = await readdir(app.migrationsPath())
  const names = files.map((file) => file.replace(/\.ts$/, '')).sort()
  await migration('rollback', ['--batch=0', `--step=${names.length - names.indexOf(name)}`])
}
