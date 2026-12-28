/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'
import router from '@adonisjs/core/services/router'
import {
  forgotPasswordThrottle,
  oauthAuthorizeThrottle,
  oauthTokenThrottle,
  setupThrottle,
} from '#start/limiter'

router.get('/health/live', [controllers.HealthChecks, 'live'])

/**
 * Installable app (docs/features/09-pwa.md): the service worker, served
 * from the root, and the offline page it keeps in cache.
 */
router.get('/sw.js', [controllers.ServiceWorker, 'show'])
router.get('/offline', [controllers.Offline, 'show'])

/**
 * Showcase of the interface components
 * (docs/features/19-interface-redesign.md), for a guest too; its
 * controller answers 404 in production.
 */
router.get('/dev/styleguide', [controllers.Styleguide, 'show'])

/**
 * Assistants (docs/features/08-mcp.md): OAuth discovery and tokens, and
 * the MCP server, authenticated by an access token of a connected app.
 * The consent page is with the pages of signed-in users.
 */
router
  .get('/.well-known/oauth-protected-resource/mcp', [
    controllers.oauth.OauthMetadata,
    'protectedResource',
  ])
  .as('oauth.protected_resource')
router
  .get('/.well-known/oauth-protected-resource', [
    controllers.oauth.OauthMetadata,
    'protectedResource',
  ])
  .as('oauth.protected_resource_root')
router
  .get('/.well-known/oauth-authorization-server', [
    controllers.oauth.OauthMetadata,
    'authorizationServer',
  ])
  .as('oauth.authorization_server')
router.post('/oauth/token', [controllers.oauth.OauthTokens, 'store']).use(oauthTokenThrottle)
router.post('/mcp', [controllers.Mcp, 'handle']).use(middleware.mcpAuth()).as('mcp.handle')
router.get('/mcp', [controllers.Mcp, 'methodNotAllowed']).as('mcp.get')
router.delete('/mcp', [controllers.Mcp, 'methodNotAllowed']).as('mcp.delete')

/**
 * Sends of the sensors (docs/features/12-sensors.md), authenticated by
 * the token of a sensor, without session nor CSRF token.
 */
router
  .post('/api/device/measures', [controllers.DeviceApis, 'store'])
  .use(middleware.deviceAuth())
  .as('device_api.store')

router.get('/setup', [controllers.Setup, 'show'])
router.post('/setup', [controllers.Setup, 'store']).use(setupThrottle)

/**
 * Pages for visitors who are not signed in.
 */
router
  .group(() => {
    router.get('/login', [controllers.auth.Session, 'create'])
    router.post('/login', [controllers.auth.Session, 'store'])

    router.get('/invitations/:token', [controllers.auth.Registration, 'create'])
    router.post('/invitations/:token', [controllers.auth.Registration, 'store'])

    router.get('/forgot-password', [controllers.auth.PasswordReset, 'create'])
    router
      .post('/forgot-password', [controllers.auth.PasswordReset, 'store'])
      .use(forgotPasswordThrottle)
    router.get('/reset-password/:token', [controllers.auth.PasswordReset, 'edit'])
    router.post('/reset-password/:token', [controllers.auth.PasswordReset, 'update'])
  })
  .use(middleware.guest())

router
  .group(() => {
    router.post('/logout', [controllers.auth.Session, 'destroy'])

    router.get('/profile', [controllers.Profile, 'edit'])
    router.put('/profile', [controllers.Profile, 'update'])
    router.put('/profile/password', [controllers.Profile, 'updatePassword'])
    router
      .delete('/profile/connected-apps/:id', [controllers.ConnectedApps, 'destroy'])
      .where('id', router.matchers.uuid())

    router
      .get('/oauth/authorize', [controllers.oauth.OauthAuthorizations, 'show'])
      .use(oauthAuthorizeThrottle)
    router.post('/oauth/authorize', [controllers.oauth.OauthAuthorizations, 'store'])

    /**
     * Vivariums (docs/features/04-vivariums.md). The home page lists them.
     * There is no route to delete a vivarium.
     */
    router.get('/', [controllers.Vivariums, 'index'])
    /**
     * The global agenda (docs/features/15-routine.md).
     */
    router.get('/agenda', [controllers.Agenda, 'index'])
    router.get('/vivariums/archived', [controllers.Vivariums, 'archived'])
    router.get('/vivariums/create', [controllers.Vivariums, 'create'])
    router.post('/vivariums', [controllers.Vivariums, 'store'])

    /**
     * Routes of one vivarium: ":id" is a UUID, so that "/vivariums/archived"
     * and "/vivariums/create" are never taken for one.
     */
    router
      .group(() => {
        router.get('/', [controllers.Vivariums, 'show'])
        router.get('/edit', [controllers.Vivariums, 'edit'])
        router.put('/', [controllers.Vivariums, 'update'])
        router.post('/archive', [controllers.Vivariums, 'archive'])
        router.post('/unarchive', [controllers.Vivariums, 'unarchive'])

        /**
         * Photos and cover (docs/features/22-gallery.md).
         */
        router.get('/photos', [controllers.Photos, 'index'])
        router.post('/photos', [controllers.Photos, 'store'])
        router
          .group(() => {
            router.put('/', [controllers.Photos, 'update'])
            router.delete('/', [controllers.Photos, 'destroy'])
            router.put('/gallery', [controllers.PhotoGalleries, 'update'])
            /**
             * Framing (docs/features/21-tank-shape-and-framing.md).
             */
            router.put('/framing', [controllers.PhotoFramings, 'update'])
            router.get('/image', [controllers.PhotoFiles, 'show'])
            router.get('/thumbnail', [controllers.PhotoFiles, 'thumbnail'])
          })
          .prefix('/photos/:photoId')
          .where('photoId', router.matchers.uuid())
        router.put('/cover', [controllers.VivariumCovers, 'update'])
        router.delete('/cover', [controllers.VivariumCovers, 'destroy'])

        /**
         * Tracked measures (docs/features/05-tracked-measures.md).
         */
        router.get('/tracked-measures', [controllers.TrackedMeasures, 'index'])
        router.post('/tracked-measures', [controllers.TrackedMeasures, 'store'])
        router.put('/tracked-measures/order', [controllers.TrackedMeasures, 'reorder'])
        /**
         * Target range and alert limits (docs/features/10-target-ranges.md).
         */
        router
          .put('/tracked-measures/:trackedMeasureId', [controllers.TrackedMeasures, 'update'])
          .where('trackedMeasureId', router.matchers.uuid())
        router
          .delete('/tracked-measures/:trackedMeasureId', [controllers.TrackedMeasures, 'destroy'])
          .where('trackedMeasureId', router.matchers.uuid())

        /**
         * Activity (docs/features/20-activity.md): "?tab=", the filters of
         * the tab and "?date=". The addresses of the two pages it replaces
         * lead to their tab.
         */
        router.get('/activity', [controllers.Activity, 'index'])
        router.get('/measures', [controllers.Activity, 'readings'])
        router.get('/log', [controllers.Activity, 'log'])

        /**
         * Readings (docs/features/06-measures.md). A reading
         * is identified by its instant in UTC ("2026-11-26T17:42:00Z"):
         * there is no route to change or delete one measure. URLs built by
         * the client encode its colons ("%3A"), which the router does
         * not decode before matching: both forms are accepted, decoded.
         */
        router.post('/readings', [controllers.Measures, 'storeReading'])
        router
          .group(() => {
            router.get('/edit', [controllers.Measures, 'editReading'])
            router.put('/', [controllers.Measures, 'updateReading'])
            router.delete('/', [controllers.Measures, 'destroyReading'])
          })
          .prefix('/readings/:measuredAt')
          .where('measuredAt', {
            match: /^\d{4}-\d{2}-\d{2}T\d{2}(:|%3A)\d{2}(:|%3A)\d{2}Z$/i,
            cast: (value) => decodeURIComponent(value),
          })

        /**
         * Entries of the log (docs/features/13-log.md).
         */
        router.post('/log', [controllers.LogEntries, 'store'])
        router
          .put('/log/:entryId', [controllers.LogEntries, 'update'])
          .where('entryId', router.matchers.uuid())
        router
          .delete('/log/:entryId', [controllers.LogEntries, 'destroy'])
          .where('entryId', router.matchers.uuid())

        /**
         * Population (docs/features/17-population.md): the inhabitants and
         * the page of each, "?page=" for its entries.
         */
        router.get('/population', [controllers.Inhabitants, 'index'])
        router.post('/population', [controllers.Inhabitants, 'store'])
        router
          .group(() => {
            router.get('/', [controllers.Inhabitants, 'show'])
            router.put('/', [controllers.Inhabitants, 'update'])
            router.delete('/', [controllers.Inhabitants, 'destroy'])
          })
          .prefix('/population/:inhabitantId')
          .where('inhabitantId', router.matchers.uuid())

        /**
         * Routine and planned entries (docs/features/15-routine.md): the
         * "To do" page, "?tab=" among its tabs, the recurring tasks and the
         * planned entries. Completing one is creating a log entry.
         */
        router.get('/todo', [controllers.Todo, 'index'])
        router.post('/recurring-tasks', [controllers.RecurringTasks, 'store'])
        router
          .put('/recurring-tasks/:taskId', [controllers.RecurringTasks, 'update'])
          .where('taskId', router.matchers.uuid())
        router
          .delete('/recurring-tasks/:taskId', [controllers.RecurringTasks, 'destroy'])
          .where('taskId', router.matchers.uuid())
        router.post('/planned-entries', [controllers.PlannedEntries, 'store'])
        router
          .put('/planned-entries/:plannedEntryId', [controllers.PlannedEntries, 'update'])
          .where('plannedEntryId', router.matchers.uuid())
        router
          .delete('/planned-entries/:plannedEntryId', [controllers.PlannedEntries, 'destroy'])
          .where('plannedEntryId', router.matchers.uuid())

        /**
         * Charts (docs/features/07-charts.md), "?range=" among the
         * ranges of MeasureSeriesService.
         */
        router.get('/charts/:code', [controllers.Charts, 'show'])

        /**
         * Sharing (docs/features/11-sharing.md): the members page, adding
         * and removing a member (owner), leaving (member).
         */
        router.get('/members', [controllers.VivariumMembers, 'index'])
        router.post('/members', [controllers.VivariumMembers, 'store'])
        router
          .delete('/members/:memberId', [controllers.VivariumMembers, 'destroy'])
          .where('memberId', router.matchers.uuid())
        router.delete('/membership', [controllers.VivariumMembers, 'leave'])

        /**
         * Sensors (docs/features/12-sensors.md): the sensors page, their
         * management (owner) and the deletion of their measures (owner
         * and members).
         */
        router.get('/devices', [controllers.Devices, 'index'])
        router.post('/devices', [controllers.Devices, 'store'])
        router
          .group(() => {
            router.patch('/', [controllers.Devices, 'update'])
            router.post('/token', [controllers.Devices, 'regenerateToken'])
            router.post('/disable', [controllers.Devices, 'disable'])
            router.post('/enable', [controllers.Devices, 'enable'])
            router.delete('/', [controllers.Devices, 'destroy'])
            router.delete('/measures', [controllers.DeviceMeasures, 'destroyPeriod'])
          })
          .prefix('/devices/:deviceId')
          .where('deviceId', router.matchers.uuid())
        router
          .delete('/device-measures/:measureId', [controllers.DeviceMeasures, 'destroy'])
          .where('measureId', router.matchers.uuid())
      })
      .prefix('/vivariums/:id')
      .where('id', router.matchers.uuid())
  })
  .use(middleware.auth())

/**
 * Administration (docs/features/03-admin.md): administrators only, others
 * get 403.
 */
router
  .group(() => {
    router.get('/users', [controllers.admin.Users, 'index'])
    router
      .put('/users/:id/admin', [controllers.admin.Users, 'toggleAdmin'])
      .where('id', router.matchers.uuid())
    router
      .delete('/users/:id', [controllers.admin.Users, 'destroy'])
      .where('id', router.matchers.uuid())
    router
      .post('/users/:id/password-reset', [controllers.admin.Users, 'createPasswordReset'])
      .where('id', router.matchers.uuid())

    router.get('/invitations', [controllers.admin.Invitations, 'index'])
    router.post('/invitations', [controllers.admin.Invitations, 'store'])
    router
      .post('/invitations/:id/renew', [controllers.admin.Invitations, 'renew'])
      .where('id', router.matchers.uuid())
    router
      .delete('/invitations/:id', [controllers.admin.Invitations, 'destroy'])
      .where('id', router.matchers.uuid())
  })
  .prefix('/admin')
  .as('admin')
  .use([middleware.auth(), middleware.admin()])
