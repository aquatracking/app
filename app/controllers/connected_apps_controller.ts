import { inject } from '@adonisjs/core'
import ConnectedApp from '#models/connected_app'
import type { HttpContext } from '@adonisjs/core/http'
import ConnectedAppPolicy from '#policies/connected_app_policy'
import { ConnectedAppService } from '#services/connected_app_service'

/**
 * Revocation of a connected app from the profile
 * (docs/features/08-mcp.md). The list is part of the profile page.
 */
export default class ConnectedAppsController {
  @inject()
  async destroy(
    { params, bouncer, response, session, i18n }: HttpContext,
    connectedAppService: ConnectedAppService
  ) {
    const app = await ConnectedApp.findOrFail(params.id)
    await bouncer.with(ConnectedAppPolicy).authorize('revoke', app)

    await connectedAppService.revoke(app)

    session.notify('success', i18n.t('profile.connected_apps.revoked', { name: app.clientName }))
    return response.redirect().toRoute('profile.edit')
  }
}
