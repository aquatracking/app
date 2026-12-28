import { UUID } from '#mcp/tool'
import { pageQs } from '#helpers/page_qs'
import type Vivarium from '#models/vivarium'
import { MEASURE_TYPES } from '#catalog/measure_types'
import type { HttpContext } from '@adonisjs/core/http'
import { SETTINGS_ROUTES } from '#helpers/navigation'
import { CHART_RANGES } from '#services/measure_series_service'
import { activityQs, requestedActivity, type ActivityContext } from '#helpers/activity_context'

/**
 * Tabs of the "To do" page of a vivarium in the query string
 * (docs/features/15-routine.md): the agenda without one, or for an
 * unknown one.
 */
export const TODO_TABS = ['agenda', 'routine', 'planned'] as const
export type TodoTab = (typeof TODO_TABS)[number]

export function todoTab(value: unknown): TodoTab {
  return TODO_TABS.find((tab) => tab === value) ?? 'agenda'
}

/**
 * Tabs of the photos of a vivarium in the query string
 * (docs/features/22-gallery.md): the gallery without one, or for an
 * unknown one.
 */
export type PhotosTab = 'gallery' | 'hidden'

export function photosTab(value: unknown): PhotosTab {
  return value === 'hidden' ? 'hidden' : 'gallery'
}

type Context = Pick<HttpContext, 'request' | 'response'>

/**
 * What a window created: the types of the reading, or the category of the
 * entry of the log.
 */
type Created = { types: string[] } | { category: string }

interface WindowReturn {
  /**
   * The page of the vivarium to go to when "from" designates none.
   */
  otherwise: 'dashboard' | 'todo' | 'activity' | 'photos'
  created?: Created
  /**
   * The inhabitant deleted with the change, whose page no longer exists
   * (docs/features/18-planned-inhabitants.md, "Renoncer").
   */
  deletedInhabitantId?: string | null
  /**
   * The photo deleted by the change, which is not opened again
   * (docs/features/23-log-photos.md).
   */
  deletedPhotoId?: string
}

/**
 * After a change made in a window, redirects to the page it was opened on
 * (docs/features/19-interface-redesign.md, "Routes et pages"). "from"
 * designates it by a value of a fixed list, never by a URL, with what the
 * page shows: "dashboard"; "chart" ("chart", the code of its parameter,
 * and "range"); "todo" ("tab"); "activity" ("activity", its encoded
 * context); "population"; "photos" ("tab", and "photo", the id of the one
 * in full screen); "inhabitant" ("inhabitant", its id, and "page");
 * "settings" ("tab"); "agenda", the global one. "activity" and
 * "inhabitant" also take "photo", when the change was made on a photo of an
 * entry in full screen (docs/features/23-log-photos.md). The address is
 * built here, on the vivarium of the change.
 */
export function redirectFromWindow(
  ctx: Context,
  vivarium: Vivarium,
  { otherwise, created, deletedInhabitantId, deletedPhotoId }: WindowReturn
) {
  const { request } = ctx
  const params = { id: vivarium.id }
  const from = request.input('from')
  const photo = requestedPhoto(request, deletedPhotoId)

  if (from === 'agenda') {
    return redirect(ctx).toRoute('agenda.index')
  }
  if (from === 'population') {
    return redirect(ctx).toRoute('inhabitants.index', params)
  }
  if (from === 'inhabitant') {
    const inhabitantId = request.input('inhabitant')
    if (typeof inhabitantId === 'string' && UUID.test(inhabitantId)) {
      if (inhabitantId === deletedInhabitantId) {
        return redirect(ctx).toRoute('inhabitants.index', params)
      }
      /**
       * What was just created is at the start of the entries.
       */
      const qs = {
        ...(!created && pageQs({ page: request.input('page') })),
        ...(photo && { photo }),
      }
      return redirect(ctx).toRoute('inhabitants.show', { ...params, inhabitantId }, { qs })
    }
  }
  if (from === 'chart') {
    const type = MEASURE_TYPES.find(({ code }) => code === request.input('chart'))
    const range = CHART_RANGES.find((value) => value === request.input('range'))
    if (type) {
      const qs = range ? { range } : {}
      return redirect(ctx).toRoute('charts.show', { ...params, code: type.code }, { qs })
    }
  }
  if (from === 'settings') {
    const tab = request.input('tab')
    if (typeof tab === 'string' && Object.hasOwn(SETTINGS_ROUTES, tab)) {
      return redirect(ctx).toRoute(SETTINGS_ROUTES[tab as keyof typeof SETTINGS_ROUTES], params)
    }
  }

  const page = (['dashboard', 'todo', 'activity', 'photos'] as const).find((name) => name === from)
  switch (page ?? otherwise) {
    case 'dashboard':
      return redirect(ctx).toRoute('vivariums.show', params)
    case 'todo': {
      const tab = page ? todoTab(request.input('tab')) : 'agenda'
      const qs = tab === 'agenda' ? {} : { tab }
      return redirect(ctx).toRoute('todo.index', params, { qs })
    }
    case 'activity':
      return redirectToActivity(ctx, vivarium, { created, photo })
    case 'photos':
      return redirectToPhotos(ctx, vivarium, { tab: photosTab(request.input('tab')), photo })
  }
}

/**
 * Redirects to the photos of a vivarium, on a tab, the gallery by default,
 * with the photo in full screen, if any.
 */
export function redirectToPhotos(
  ctx: Pick<Context, 'response'>,
  vivarium: Vivarium,
  { tab, photo }: { tab?: PhotosTab; photo?: string }
) {
  const qs = { ...(tab === 'hidden' && { tab }), ...(photo && { photo }) }
  return redirect(ctx).toRoute('photos.index', { id: vivarium.id }, { qs })
}

/**
 * After a change made on a photo, goes back to the activity or to the
 * inhabitant it was opened on ("from"; docs/features/23-log-photos.md),
 * otherwise to the photos.
 */
export function redirectFromPhoto(
  ctx: Context,
  vivarium: Vivarium,
  { deletedPhotoId, ...photos }: { deletedPhotoId?: string; tab: PhotosTab; photo?: string }
) {
  return ['activity', 'inhabitant'].includes(ctx.request.input('from'))
    ? redirectFromWindow(ctx, vivarium, { otherwise: 'activity', deletedPhotoId })
    : redirectToPhotos(ctx, vivarium, photos)
}

/**
 * Redirects to the activity page, in the context the change was made
 * from ("activity"): same tab, filters and date, or the whole activity
 * without one. After a creation, to the start of the list, with the tab
 * and the filter only when they show what was created. With the photo to
 * keep open, if any.
 */
export function redirectToActivity(
  ctx: Context,
  vivarium: Vivarium,
  { created, photo }: { created?: Created; photo?: string } = {}
) {
  const context = requestedActivity(ctx.request)
  const shown =
    context && (created ? shows(context, created) && { ...context, date: null } : context)
  return redirect(ctx).toRoute(
    'activity.index',
    { id: vivarium.id },
    { qs: { ...(shown && activityQs(shown)), ...(photo && { photo }) } }
  )
}

function requestedPhoto(request: Context['request'], deletedPhotoId?: string) {
  const photo = request.input('photo')
  return typeof photo === 'string' && UUID.test(photo) && photo !== deletedPhotoId
    ? photo
    : undefined
}

function shows({ tab, type, category }: ActivityContext, created: Created) {
  return 'types' in created
    ? (tab === 'all' || tab === 'readings') &&
        category === null &&
        (type === null || created.types.includes(type))
    : (tab === 'all' || tab === 'log') &&
        type === null &&
        (category === null || category === created.category)
}

/**
 * "withQs(false)": the raw query string of the change, which
 * "forwardQueryString" (config/app.ts) would forward, stays out.
 */
function redirect({ response }: Pick<Context, 'response'>) {
  return response.redirect().withQs(false)
}
