import Vivarium from '#models/vivarium'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { PhotoService } from '#services/photo_service'
import VivariumPolicy from '#policies/vivarium_policy'
import { redirectFromPhoto } from '#helpers/window_return'
import { updatePhotoGalleryValidator } from '#validators/photo'

/**
 * Whether a photo is in the gallery or hidden (docs/features/22-gallery.md).
 */
export default class PhotoGalleriesController {
  /**
   * Hides a photo or puts it back in the gallery, then goes back to the
   * tab it left, or to the photo on the page it was opened on. A photo of
   * an entry of the log is added to the gallery rather than put back: it
   * may never have been there.
   */
  @inject()
  async update(
    { params, bouncer, request, response, session, i18n }: HttpContext,
    photoService: PhotoService
  ) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const { inGallery } = await request.validateUsing(updatePhotoGalleryValidator)

    const { logEntryId } = await photoService.setInGallery(vivarium, params.photoId, inGallery, {
      mayRemoveCover: await bouncer.with(VivariumPolicy).allows('update', vivarium),
    })

    const shown = logEntryId ? 'added_to_gallery' : 'restored'
    session.notify('success', i18n.t(`photos.notifications.${inGallery ? shown : 'hidden'}`))
    return redirectFromPhoto({ request, response }, vivarium, {
      tab: inGallery ? 'hidden' : 'gallery',
    })
  }
}
