import { readFileSync } from 'node:fs'
import app from '@adonisjs/core/services/app'

/**
 * Version of the app, from its package.json: the build copies it next to
 * the compiled code. Adonis never fills `app.version` on its own.
 */
export const APP_VERSION: string = JSON.parse(
  readFileSync(app.makePath('package.json'), 'utf8')
).version
