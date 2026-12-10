import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import type { AgendaService, Viewer } from '#services/agenda_service'
import AgendaDayTransformer from '#transformers/agenda_day_transformer'
import { FREQUENCIES, MAX_INTERVALS, MONTH_WEEKS, WEEKDAYS } from '#models/recurring_task'

/**
 * The values a recurrence accepts, as the server checks them, for the
 * "Plan" window (docs/features/15-routine.md).
 */
export function recurrenceOptions() {
  return {
    frequencies: [...FREQUENCIES],
    maxIntervals: MAX_INTERVALS,
    monthWeeks: [...MONTH_WEEKS],
    weekdays: [...WEEKDAYS],
  }
}

type AgendaSlices = { index: number } | { count: number }

/**
 * The slices of the agenda a request asks for: one slice by its index
 * ("?slice="), the first one when missing or invalid, or, in a partial
 * reload, the slices 0 to N - 1 ("?slices=N") that a page reads again on
 * a live update (docs/features/16-live-updates.md).
 */
export function agendaSlices({ request }: Pick<HttpContext, 'request'>): AgendaSlices {
  const qs = request.qs()
  const count = Number.parseInt(String(qs.slices ?? ''), 10)
  if (request.header('x-inertia-partial-data') && Number.isInteger(count) && count > 0) {
    return { count }
  }
  const index = Number.parseInt(String(qs.slice ?? ''), 10)
  return { index: Number.isInteger(index) && index > 0 ? index : 0 }
}

/**
 * Props of a slice of the agenda (docs/features/15-routine.md): its
 * days, merged by the client with those already shown, the index of the
 * next slice, null after the last one, and the last day of the agenda.
 * The slices 0 to N - 1 replace the days shown instead: they are not a
 * merged prop. The days of a merged prop are a value, not a callback:
 * the slice is read before the page is rendered, unless a partial reload
 * leaves them out (suggestions of the log). Without agenda (null), no
 * day.
 */
export async function agendaSliceProps(
  { inertia, request }: Pick<HttpContext, 'inertia' | 'request'>,
  agendaService: AgendaService,
  vivariums: Vivarium[],
  user: User,
  viewer: Viewer,
  slices: AgendaSlices | null
) {
  const partial = request.header('x-inertia-partial-data')
  const wanted = slices !== null && (!partial || partial.split(',').includes('agendaDays'))
  const slice = !wanted
    ? null
    : 'count' in slices
      ? await agendaService.slices(vivariums, viewer, slices.count)
      : await agendaService.slice(vivariums, viewer, slices.index)
  const days = AgendaDayTransformer.transform(slice?.days ?? [], user, viewer.i18n)
  return {
    agendaDays: slices !== null && 'count' in slices ? days : inertia.merge(days),
    agendaNext: slice?.next ?? null,
    agendaLimit: agendaService.limit(viewer),
  }
}
