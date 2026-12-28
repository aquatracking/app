import Vivarium from '#models/vivarium'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { PhotoService } from '#services/photo_service'
import VivariumPolicy from '#policies/vivarium_policy'
import { redirectToPhotos } from '#helpers/window_return'
import { updatePhotoGalleryValidator } from '#validators/photo'

/**
 * Whether a photo is in the gallery or hidden (docs/features/22-gallery.md).
 */
export default class PhotoGalleriesController {
  /**
   * Hides a photo or puts it back in the gallery, then goes back to the
   * tab it left.
   */
  @inject()
  async update(
    { params, bouncer, request, response, session, i18n }: HttpContext,
    photoService: PhotoService
  ) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const { inGallery } = await request.validateUsing(updatePhotoGalleryValidator)

    await photoService.setInGallery(vivarium, params.photoId, inGallery, {
      mayRemoveCover: await bouncer.with(VivariumPolicy).allows('update', vivarium),
    })

    session.notify('success', i18n.t(`photos.notifications.${inGallery ? 'restored' : 'hidden'}`))
    return redirectToPhotos({ response }, vivarium, { tab: inGallery ? 'hidden' : 'gallery' })
  }
}
