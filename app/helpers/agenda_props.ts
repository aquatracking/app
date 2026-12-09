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

/**
 * Index of the slice of the agenda in the query string ("?slice="), the
 * first one when missing or invalid.
 */
export function sliceIndex(qs: Record<string, unknown>) {
  const index = Number.parseInt(String(qs.slice ?? ''), 10)
  return Number.isInteger(index) && index > 0 ? index : 0
}

/**
 * Props of a slice of the agenda (docs/features/15-routine.md): its
 * days, merged by the client with those already shown, the index of the
 * next slice, null after the last one, and the last day of the agenda.
 * The days of a merged prop are a value, not a callback: the slice is
 * read before the page is rendered, unless a partial reload leaves them
 * out (suggestions of the log). Without agenda (null index), no day.
 */
export async function agendaSliceProps(
  { inertia, request }: Pick<HttpContext, 'inertia' | 'request'>,
  agendaService: AgendaService,
  vivariums: Vivarium[],
  user: User,
  viewer: Viewer,
  index: number | null
) {
  const partial = request.header('x-inertia-partial-data')
  const wanted = index !== null && (!partial || partial.split(',').includes('agendaDays'))
  const slice = wanted ? await agendaService.slice(vivariums, viewer, index) : null
  return {
    agendaDays: inertia.merge(AgendaDayTransformer.transform(slice?.days ?? [], user, viewer.i18n)),
    agendaNext: slice?.next ?? null,
    agendaLimit: agendaService.limit(viewer),
  }
}
