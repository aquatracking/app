import { usePage } from '@inertiajs/vue3'
import { useNow } from '~/composables/use_now'
import { dateIn } from '~/composables/use_vivarium'

/**
 * Units of a relative time ("3 days ago"), from the largest, with their
 * length in seconds.
 */
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

/**
 * Formats the UTC instants sent by the server, in the language and the
 * IANA time zone of the user (docs/architecture.md).
 */
export function useDates() {
  const page = usePage()
  const now = useNow()

  function formatDate(iso: string): string {
    return new Intl.DateTimeFormat(page.props.locale, {
      dateStyle: 'medium',
      timeZone: page.props.timezone,
    }).format(new Date(iso))
  }

  function formatDateTime(iso: string): string {
    return new Intl.DateTimeFormat(page.props.locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: page.props.timezone,
    }).format(new Date(iso))
  }

  /**
   * "3 oct.", or "3 oct. 2025" when it is not this year.
   */
  function formatShortDate(iso: string): string {
    const yearOf = (instant: number) => dateIn(instant, page.props.timezone).slice(0, 4)
    return new Intl.DateTimeFormat(page.props.locale, {
      day: 'numeric',
      month: 'short',
      year: yearOf(Date.parse(iso)) === yearOf(now.value) ? undefined : 'numeric',
      timeZone: page.props.timezone,
    }).format(new Date(iso))
  }

  function formatTime(iso: string): string {
    return new Intl.DateTimeFormat(page.props.locale, {
      timeStyle: 'short',
      timeZone: page.props.timezone,
    }).format(new Date(iso))
  }

  /**
   * "3 days ago", "in 2 hours": the largest unit that fits, from now
   * (useNow): the server rendering and the hydration agree, then it
   * follows the clock of the browser. The short style shortens the units
   * below the month ("il y a 3 j"): in French, it writes "m." for months,
   * which reads as minutes.
   */
  function formatRelative(iso: string, style: 'long' | 'short' = 'long'): string {
    const seconds = (Date.parse(iso) - now.value) / 1000
    const [unit, length] = UNITS.find(([, size]) => Math.abs(seconds) >= size) ?? ['minute', 0]
    return new Intl.RelativeTimeFormat(page.props.locale, {
      numeric: 'auto',
      style: unit === 'year' || unit === 'month' ? 'long' : style,
    }).format(length === 0 ? 0 : Math.round(seconds / length), unit)
  }

  /**
   * "12 décembre 2026", for a day without time ("YYYY-MM-DD"): the same
   * one in every time zone.
   */
  function formatDay(day: string): string {
    return new Intl.DateTimeFormat(page.props.locale, {
      dateStyle: 'long',
      timeZone: 'UTC',
    }).format(new Date(day))
  }

  /**
   * "Décembre 2026", the month of a day, as a title.
   */
  function formatMonth(day: string): string {
    const month = new Intl.DateTimeFormat(page.props.locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(day))
    return month.charAt(0).toLocaleUpperCase(page.props.locale) + month.slice(1)
  }

  return {
    formatDate,
    formatDateTime,
    formatShortDate,
    formatTime,
    formatRelative,
    formatDay,
    formatMonth,
  }
}
