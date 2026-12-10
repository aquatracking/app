import { defineConfig } from '@adonisjs/transmit'

/**
 * Live updates (docs/features/16-live-updates.md): a ping every 30
 * seconds, so that a proxy does not close an idle stream, and no
 * transport: the subscribers are kept in memory, by one process.
 */
export default defineConfig({
  pingInterval: '30s',
  transport: null,
})
