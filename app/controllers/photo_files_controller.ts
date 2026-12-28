import Vivarium from '#models/vivarium'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { PhotoService } from '#services/photo_service'
import VivariumPolicy from '#policies/vivarium_policy'

/**
 * The files of a photo (docs/features/22-gallery.md), hidden ones
 * included. They are never served by the static server: this controller
 * checks VivariumPolicy. The content of a photo never changes: browsers
 * keep it for a year.
 */
@inject()
export default class PhotoFilesController {
  constructor(protected photoService: PhotoService) {}

  async show(ctx: HttpContext) {
    return this.stream(ctx, 'image')
  }

  /**
   * The thumbnail, or the photo when it has none.
   */
  async thumbnail(ctx: HttpContext) {
    return this.stream(ctx, 'thumbnail')
  }

  private async stream({ params, bouncer, response }: HttpContext, kind: 'image' | 'thumbnail') {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const photo = await vivarium.related('photos').query().where('id', params.photoId).firstOrFail()

    const file = await this.photoService.file(photo, kind)
    if (!file) {
      return response.notFound()
    }
    response.header('Content-Type', 'image/webp')
    response.header('Cache-Control', 'private, max-age=31536000, immutable')
    return response.stream(file)
  }
}
