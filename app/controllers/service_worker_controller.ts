import { APP_VERSION } from '#helpers/app_version'
import { urlFor } from '@adonisjs/core/services/url_builder'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Service worker of the installable app (docs/features/09-pwa.md). Served
 * from the root, since a service worker only controls the URLs under its
 * own path, and never kept by the browser cache, so that each visit
 * checks for a new version.
 */
export default class ServiceWorkerController {
  async show({ view, response }: HttpContext) {
    response.header('Content-Type', 'text/javascript; charset=utf-8')
    response.header('Cache-Control', 'no-cache')
    return view.render('service_worker', {
      cacheName: `aquatracking-${APP_VERSION}`,
      offlineUrl: urlFor('offline.show'),
    })
  }
}
