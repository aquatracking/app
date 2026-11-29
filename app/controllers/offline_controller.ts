import type { HttpContext } from '@adonisjs/core/http'

/**
 * Offline page of the installable app (docs/features/09-pwa.md), kept in
 * cache by the service worker and shown when a page cannot be loaded.
 */
export default class OfflineController {
  async show({ view }: HttpContext) {
    return view.render('offline')
  }
}
