import Vivarium from '#models/vivarium'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { PhotoService } from '#services/photo_service'
import VivariumPolicy from '#policies/vivarium_policy'
import { redirectFromWindow } from '#helpers/window_return'
import { updatePhotoFramingValidator } from '#validators/photo'

/**
 * The framing of the cover of a vivarium
 * (docs/features/21-tank-shape-and-framing.md).
 */
export default class PhotoFramingsController {
  /**
   * Saves the framing of the photo of the URL, or clears it, then goes
   * back to the page the window was opened on ("from"), the photos by
   * default.
   */
  @inject()
  async update(ctx: HttpContext, photoService: PhotoService) {
    const { params, bouncer, request, session, i18n } = ctx
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)
    const { x, y, height } = await request.validateUsing(updatePhotoFramingValidator)

    /**
     * The validator refuses a part of the values: all are given or none.
     */
    const frame = x === null || y === null || height === null ? null : { x, y, height }
    await photoService.frame(vivarium, params.photoId, frame)

    session.notify('success', i18n.t('vivariums.framing.saved'))
    return redirectFromWindow(ctx, vivarium, { otherwise: 'photos' })
  }
}
