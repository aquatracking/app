import { usePage } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'

/**
 * Where a recurring task or a planned entry stands for the user, as the
 * server computes it (docs/features/15-routine.md, "Marque").
 */
export interface DueMark {
  status: 'upcoming' | 'today' | 'overdue'
  days: number
}

/**
 * A recurrence as entered in the "Plan" window.
 */
export interface RecurrenceDraft {
  frequency: string
  interval: number
  weekdays: number[]
  monthDay: number | null
  monthWeek: number | null
  startsOn: string
  endsOn: string
}

/**
 * Where a form of the routine goes back after saving
 * (docs/features/15-routine.md): the "To do" page of the vivarium, on its
 * tab, the global agenda, or the population and the page of an
 * inhabitant (docs/features/17-population.md).
 */
export type RoutineReturn =
  | { from: 'todo'; tab?: string }
  | { from: 'agenda' }
  | { from: 'population' }
  | { from: 'inhabitant'; inhabitant: string }

/**
 * The query string that carries it to the server.
 */
export function returnQs(returnTo: RoutineReturn): Record<string, string> {
  if (returnTo.from === 'inhabitant') {
    return { from: 'inhabitant', inhabitant: returnTo.inhabitant }
  }
  return returnTo.from === 'todo' && returnTo.tab && returnTo.tab !== 'agenda'
    ? { from: 'todo', tab: returnTo.tab }
    : { from: returnTo.from }
}

/**
 * Labels of the routine and of the agenda, in the language of the user.
 * The dates are local dates ("YYYY-MM-DD") already computed by the
 * server in the time zone of the user: they are only written here.
 */
export function useRoutine() {
  const page = usePage()
  const { t } = useI18n()

  function capitalize(text: string) {
    return text.charAt(0).toLocaleUpperCase(page.props.locale) + text.slice(1)
  }

  function format(date: string, options: Intl.DateTimeFormatOptions) {
    return new Intl.DateTimeFormat(page.props.locale, { ...options, timeZone: 'UTC' }).format(
      new Date(`${date}T00:00:00Z`)
    )
  }

  /**
   * "Samedi 12 décembre".
   */
  function dayLabel(date: string) {
    return capitalize(format(date, { weekday: 'long', day: 'numeric', month: 'long' }))
  }

  /**
   * "samedi 12 décembre", within a sentence.
   */
  function dateLabel(date: string) {
    return format(date, { weekday: 'long', day: 'numeric', month: 'long' })
  }

  /**
   * "jeudi 10 décembre 2027": a date a year away, such as the last day
   * of the agenda, which would otherwise read as today.
   */
  function yearDateLabel(date: string) {
    return format(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  }

  /**
   * "12 déc.", after the title of a planned entry in a list of options.
   */
  function shortDate(date: string) {
    return format(date, { day: 'numeric', month: 'short' })
  }

  /**
   * Name of an ISO day of the week (1 is Monday): the 1st of January 2024
   * was a Monday.
   */
  function weekdayName(weekday: number) {
    return format(`2024-01-0${weekday}`, { weekday: 'long' })
  }

  /**
   * "Aujourd'hui", "Demain", "Dans 3 jours", "En retard de 2 jours".
   */
  function markLabel(mark: DueMark) {
    return t(`routine.marks.${mark.status}`, { days: mark.days })
  }

  /**
   * The summary of a recurrence being entered, written as the server
   * writes it (app/helpers/routine_labels.ts): "Chaque mardi et
   * vendredi", "Tous les jours, du 10 au 14 décembre". Neither the next
   * date nor the number of dates: computing them would copy the rule of
   * the server (docs/architecture.md).
   */
  function recurrenceSummary(recurrence: RecurrenceDraft) {
    const locale = page.props.locale
    const { interval } = recurrence
    let summary: string
    if (recurrence.frequency === 'day') {
      summary = t('routine.summary.day', { interval })
    } else if (recurrence.frequency === 'week') {
      const days = new Intl.ListFormat(locale, { type: 'conjunction' }).format(
        [...recurrence.weekdays].sort((a, b) => a - b).map(weekdayName)
      )
      summary = t('routine.summary.week', { interval, days })
    } else {
      const day =
        recurrence.monthWeek === null
          ? t('routine.summary.month_day', { day: recurrence.monthDay ?? 1 })
          : t('routine.summary.month_rank', {
              rank: t(`routine.ranks.${recurrence.monthWeek}`),
              weekday: weekdayName(recurrence.weekdays[0] ?? 1),
            })
      summary = t('routine.summary.month', { interval, day })
    }
    const { startsOn, endsOn } = recurrence
    if (!endsOn || !startsOn || endsOn < startsOn) {
      return summary
    }
    const dayMonth = (date: string) => format(date, { day: 'numeric', month: 'long' })
    const sameMonth = startsOn.slice(0, 7) === endsOn.slice(0, 7)
    return t(sameMonth ? 'routine.summary.period_same_month' : 'routine.summary.period', {
      summary,
      from: dayMonth(startsOn),
      to: dayMonth(endsOn),
      fromDay: Number(startsOn.slice(8)),
      toDay: Number(endsOn.slice(8)),
    })
  }

  return {
    dayLabel,
    dateLabel,
    yearDateLabel,
    shortDate,
    weekdayName,
    markLabel,
    recurrenceSummary,
  }
}
