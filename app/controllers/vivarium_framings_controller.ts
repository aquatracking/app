import Vivarium from '#models/vivarium'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import VivariumPolicy from '#policies/vivarium_policy'
import { updateVivariumFramingValidator } from '#validators/vivarium'
import { VivariumImageService } from '#services/vivarium_image_service'

/**
 * The framing of the image of a vivarium
 * (docs/features/21-tank-shape-and-framing.md).
 */
export default class VivariumFramingsController {
  /**
   * Saves the framing of the image named in the URL, or clears it.
   */
  @inject()
  async update(
    { params, bouncer, request, response, session, i18n }: HttpContext,
    vivariumImageService: VivariumImageService
  ) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)
    const { x, y, height } = await request.validateUsing(updateVivariumFramingValidator)

    /**
     * The validator refuses a part of the values: all are given or none.
     */
    const frame = x === null || y === null || height === null ? null : { x, y, height }
    await vivariumImageService.frame(vivarium, params.filename, frame)

    session.notify('success', i18n.t('vivariums.framing.saved'))
    return response.redirect().toRoute('vivariums.edit', { id: vivarium.id })
  }
}
