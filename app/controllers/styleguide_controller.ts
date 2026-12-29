import app from '@adonisjs/core/services/app'
import { TANK_SHAPES } from '#models/vivarium'
import { errors, type HttpContext } from '@adonisjs/core/http'

/**
 * Showcase of the interface components, a development tool
 * (docs/features/19-interface-redesign.md): it does not exist in
 * production, where it answers like an unknown URL.
 */
export default class StyleguideController {
  async show({ inertia, request }: HttpContext) {
    if (app.inProduction) {
      throw new errors.E_ROUTE_NOT_FOUND([request.method(), request.url()])
    }
    return inertia.render('dev/styleguide', { tankShapes: TANK_SHAPES })
  }
}
