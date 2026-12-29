import { UUID } from '#mcp/tool'
import type Photo from '#models/photo'
import Vivarium from '#models/vivarium'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { isDay } from '#helpers/activity_context'
import { WindowProps } from '#helpers/window_props'
import VivariumPolicy from '#policies/vivarium_policy'
import PhotoTransformer from '#transformers/photo_transformer'
import VivariumTransformer from '#transformers/vivarium_transformer'
import { PhotoService, type PhotoCursor } from '#services/photo_service'
import { createPhotoValidator, updatePhotoValidator } from '#validators/photo'
import { photosTab, redirectFromPhoto, redirectToPhotos } from '#helpers/window_return'

/**
 * The photos of a vivarium (docs/features/22-gallery.md): seen, added,
 * edited and deleted by its owner and its members. No change on an
 * archived vivarium.
 */
@inject()
export default class PhotosController {
  constructor(
    protected photoService: PhotoService,
    protected windowProps: WindowProps
  ) {}

  /**
   * The gallery, or with "?tab=hidden" the hidden photos, by batches that
   * the page loads while scrolling: "?after=" is where one starts. A photo
   * ("?photo=") is shown in full screen, over its own tab. Its props are
   * apart from the grid: a partial visit asks for them alone, and the
   * batches already loaded stay.
   */
  async index({ params, auth, bouncer, request, response, inertia, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.query()
      .where('id', params.id)
      .withScopes((scopes) => scopes.withSharing())
      .preload('cover')
      .firstOrFail()
    await bouncer.with(VivariumPolicy).authorize('view', vivarium)
    const user = auth.getUserOrFail()
    const qs = request.qs()
    const tab = photosTab(qs.tab)

    const photo = qs.photo === undefined ? null : await this.requestedPhoto(vivarium, qs.photo)
    if (qs.photo !== undefined && !photo) {
      session.notify('error', i18n.t('photos.not_found'))
      return redirectToPhotos({ response }, vivarium, { tab })
    }

    const inGallery = photo ? photo.inGallery : tab !== 'hidden'
    const mayChooseCover = await bouncer.with(VivariumPolicy).allows('update', vivarium)

    /**
     * Where the next batch starts, known once this one is loaded: Inertia
     * asks for the cursor after the photos.
     */
    let next: string | null = null

    return inertia.render('photos/index', {
      vivarium: VivariumTransformer.transform(vivarium, user).useVariant('forViewer'),
      tab: inGallery ? ('gallery' as const) : ('hidden' as const),
      /**
       * Whether a photo is hidden: the tabs are shown.
       */
      hasHidden: () => this.photoService.has(vivarium, false),
      /**
       * Whether to tell the owner how to choose a cover.
       */
      coverHint: async () =>
        mayChooseCover &&
        inGallery &&
        !vivarium.cover &&
        (await this.photoService.has(vivarium, true)),
      photos: inertia
        .scroll(
          async () => {
            const batch = await this.photoService.batch(vivarium, inGallery, cursor(qs.after))
            next = batch.next && `${batch.next.takenOn}_${batch.next.id}`
            return PhotoTransformer.paginate(batch.photos, { next }, user, vivarium)
          },
          () => ({
            pageName: 'after',
            currentPage: cursor(qs.after) ? String(qs.after) : null,
            nextPage: next,
            previousPage: null,
          })
        )
        .matchOn('id'),
      photo: photo
        ? PhotoTransformer.transform(photo, user, vivarium).useVariant('withLogEntry')
        : null,
      neighbours: () => (photo ? this.photoService.neighbours(vivarium, photo) : null),
      ...this.windowProps.props({ auth, inertia, i18n }, vivarium),
    })
  }

  /**
   * Adds one photo, to the gallery or to an entry of the log, whose date
   * it takes: the validator requires a date without an entry. The only
   * action that always answers in JSON: the windows send them one by one
   * without leaving the page. Its refusals are answered in JSON by
   * HttpExceptionHandler.
   */
  async store({ params, auth, bouncer, request, response }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const user = auth.getUserOrFail()
    const { image, takenOn, caption, logEntryId, inGallery, ...area } = await request.validateUsing(
      createPhotoValidator,
      { meta: { timezone: user.timezone } }
    )

    /**
     * The validator refuses a part of the values: all are given or none.
     */
    const { cropX, cropY, cropWidth, cropHeight } = area
    const crop =
      cropX === undefined ||
      cropY === undefined ||
      cropWidth === undefined ||
      cropHeight === undefined
        ? null
        : { x: cropX, y: cropY, width: cropWidth, height: cropHeight }
    const photo = await this.photoService.add(vivarium, user, {
      sourcePath: image.tmpPath!,
      crop,
      caption: caption ?? null,
      ...(logEntryId ? { logEntryId, inGallery: inGallery ?? false } : { takenOn: takenOn! }),
    })

    return response.created({ id: photo.id })
  }

  /**
   * Saves the date and the caption, then goes back to the photo, still
   * open, on the page it was opened on.
   */
  async update({ params, auth, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)
    const photo = await this.find(vivarium, params.photoId)
    const { takenOn, caption } = await request.validateUsing(updatePhotoValidator, {
      meta: { timezone: auth.getUserOrFail().timezone, takenOn: photo.takenOn.toISODate()! },
    })

    await this.photoService.update(vivarium, photo.id, { takenOn, caption })

    session.notify('success', i18n.t('photos.notifications.updated'))
    return redirectFromPhoto({ request, response }, vivarium, {
      tab: photo.inGallery ? 'gallery' : 'hidden',
      photo: photo.id,
    })
  }

  /**
   * Deletes a photo, then goes back to the tab it was in, or to the
   * page it was opened on.
   */
  async destroy({ params, bouncer, request, response, session, i18n }: HttpContext) {
    const vivarium = await Vivarium.findOrFail(params.id)
    await bouncer.with(VivariumPolicy).authorize('record', vivarium)

    const { inGallery } = await this.photoService.delete(vivarium, params.photoId, {
      mayRemoveCover: await bouncer.with(VivariumPolicy).allows('update', vivarium),
    })

    session.notify('success', i18n.t('photos.notifications.deleted'))
    return redirectFromPhoto({ request, response }, vivarium, {
      deletedPhotoId: params.photoId,
      tab: inGallery ? 'gallery' : 'hidden',
    })
  }

  /**
   * The photo to show in full screen, with its entry of the log, null when
   * it is not one of the vivarium, or no more.
   */
  private async requestedPhoto(vivarium: Vivarium, id: unknown): Promise<Photo | null> {
    if (typeof id !== 'string' || !UUID.test(id)) {
      return null
    }
    return vivarium
      .related('photos')
      .query()
      .where('id', id)
      .preload('author')
      .preload('logEntry')
      .first()
  }

  private find(vivarium: Vivarium, id: string) {
    return vivarium.related('photos').query().where('id', id).firstOrFail()
  }
}

/**
 * Where a batch starts, "<date>_<id>" of the last photo received. Any
 * other value gives the first batch.
 */
function cursor(value: unknown): PhotoCursor | null {
  const [takenOn, id] = typeof value === 'string' ? value.split('_') : []
  return takenOn && id && isDay(takenOn) && UUID.test(id) ? { takenOn, id } : null
}
