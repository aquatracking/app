import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'

/**
 * Days overdue after which a badge gets solid and dark.
 */
export const LONG_OVERDUE_DAYS = 7

/**
 * Where a recurring task or a planned entry stands for the user, as the
 * server computes it (docs/features/15-routine.md, "Marque").
 */
export interface DueMark {
  status: 'upcoming' | 'today' | 'overdue'
  days: number
}

/**
 * What tells a line of the agenda from the others of its list.
 */
export function agendaItemKey({ task, entry, measure, vivarium }: Data.AgendaItem) {
  return task?.id ?? entry?.id ?? `${vivarium.id}-${measure?.code ?? 'measures'}`
}

/**
 * The days from a local date to another, negative towards the past.
 */
export function daysBetween(from: string, to: string) {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000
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
   * "Jeudi 10 décembre 2027": a day of the agenda a year away or more,
   * which would otherwise read as one of this year.
   */
  function yearDateLabel(date: string) {
    return capitalize(
      format(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    )
  }

  /**
   * "Dimanche 20 déc.", a day of the next 7 on a narrow screen.
   */
  function shortDayLabel(date: string) {
    return capitalize(format(date, { weekday: 'long', day: 'numeric', month: 'short' }))
  }

  /**
   * "12 déc.", or "12 déc. 2027", after the title of a planned entry in a list of options.
   */
  function shortDate(date: string, withYear = false) {
    return format(date, {
      day: 'numeric',
      month: 'short',
      year: withYear ? 'numeric' : undefined,
    })
  }

  /**
   * "déc.", or "déc. 2027", beside the number of the day.
   */
  function shortMonth(date: string, withYear = false) {
    return format(date, { month: 'short', year: withYear ? 'numeric' : undefined })
  }

  /**
   * "dimanche", beside the number of the day.
   */
  function dayName(date: string) {
    return format(date, { weekday: 'long' })
  }

  /**
   * Name of an ISO day of the week (1 is Monday): the 1st of January 2024
   * was a Monday.
   */
  function weekdayName(weekday: number) {
    return dayName(`2024-01-0${weekday}`)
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
    shortDayLabel,
    shortDate,
    shortMonth,
    dayName,
    weekdayName,
    markLabel,
    recurrenceSummary,
  }
}
