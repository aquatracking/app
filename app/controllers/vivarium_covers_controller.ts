import Vivarium from '#models/vivarium'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { PhotoService } from '#services/photo_service'
import VivariumPolicy from '#policies/vivarium_policy'
import { updateVivariumCoverValidator } from '#validators/photo'
import { redirectFromWindow, redirectToPhotos } from '#helpers/window_return'

/**
 * The cover of a vivarium, the photo its tank shows
 * (docs/features/22-gallery.md): chosen by its owner only.
 */
@inject()
export default class VivariumCoversController {
  constructor(protected photoService: PhotoService) {}

  /**
   * Chooses the cover, then goes back to the photo, still open.
   */
  async update({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)
    const { photoId } = await request.validateUsing(updateVivariumCoverValidator)

    await this.photoService.chooseCover(vivarium, photoId)

    session.notify('success', i18n.t('photos.notifications.cover_chosen'))
    return redirectToPhotos({ response }, vivarium, { photo: photoId })
  }

  /**
   * Goes back to the drawing, then to the page it was asked on ("from"):
   * the settings, or the photo, still open; the photos by default.
   */
  async destroy(ctx: HttpContext) {
    const { params, bouncer, session, i18n } = ctx
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('update', vivarium)

    await this.photoService.removeCover(vivarium)

    session.notify('success', i18n.t('photos.notifications.cover_removed'))
    return redirectFromWindow(ctx, vivarium, { otherwise: 'photos' })
  }
}
