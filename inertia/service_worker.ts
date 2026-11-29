import { urlFor } from '~/client'

/**
 * Registers the service worker of the installable app
 * (docs/features/09-pwa.md), in production only: in development, it
 * would keep Vite assets that HMR replaces. A failure (browser without
 * service workers, page served over HTTP) leaves the app as it is.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  window.addEventListener('load', () => {
    navigator.serviceWorker.register(urlFor('service_worker.show'), { scope: '/' }).catch(() => {})
  })
}
