import type { ApiResponse } from '@japa/api-client'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import db from '@adonisjs/lucid/services/db'

/**
 * Waits until the given number of connections of the database wait for a
 * lock, on a table or on rows. Tests of concurrency hold a lock in a
 * transaction of their own, start the requests, then release it once they
 * all wait, so that they overlap (docs/architecture.md, tests).
 */
export async function waitForLockWaiters(count: number) {
  /**
   * Checked every 20 ms for 10 seconds at most: the requests usually wait
   * within a few checks, a loaded machine can take longer.
   */
  for (let attempt = 0; attempt < 500; attempt++) {
    const { rows } = await db.rawQuery(
      `select count(*)::int as waiting from pg_stat_activity
        where datname = current_database() and wait_event_type = 'Lock'`
    )
    if (rows[0].waiting >= count) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error(`Expected ${count} connections waiting for a lock`)
}

/**
 * Sends requests one after the other while a row is locked, each once the
 * one before waits, makes a change behind them, if any, then lets them go
 * on: in the order they were sent when they need locks that exclude each
 * other.
 */
export async function sendWhileLocked(
  table: 'vivariums' | 'log_entries',
  id: string,
  sends: (() => PromiseLike<ApiResponse>)[],
  change?: (blocker: TransactionClientContract) => Promise<unknown>
) {
  const blocker = await db.transaction()
  try {
    await blocker.from(table).where('id', id).forUpdate()
    const sent: Promise<ApiResponse>[] = []
    for (const send of sends) {
      /**
       * A request is sent when awaited: Promise.resolve sends it now.
       */
      sent.push(Promise.resolve(send()))
      await waitForLockWaiters(sent.length)
    }
    await change?.(blocker)
    await blocker.commit()
    return await Promise.all(sent)
  } finally {
    if (!blocker.isCompleted) {
      await blocker.rollback()
    }
  }
}
