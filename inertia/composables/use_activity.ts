import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'
import { useTargetRanges, type TargetStatus } from '~/composables/use_target_ranges'

type ActivityItem = Data.ActivityDay['items'][number]
type ItemOf<Kind extends ActivityItem['kind']> = Extract<ActivityItem, { kind: Kind }>

export type ReadingItem = ItemOf<'reading'>
export type EntryItem = ItemOf<'entry'>
export type DeviceItem = ItemOf<'device'>

/**
 * The bound of a group of measures that has its status, "both" when they
 * share it, null when there is nothing to tell apart.
 */
export type StatusBound = 'min' | 'max' | 'both' | null

const DAY_IN_MS = 24 * 3600 * 1000

/**
 * Labels of the activity (docs/features/20-activity.md), in the language
 * of the user.
 */
export function useActivity() {
  const page = usePage()
  const { t } = useI18n()
  const { statusLabel } = useTargetRanges()

  /**
   * The header of a local day, "YYYY-MM-DD" as the server gives it:
   * "Aujourd'hui, vendredi 18 décembre", "Hier, …", otherwise the day,
   * with its year when it is not that of today. The calendar day is
   * formatted in UTC: it is already the one of the user.
   */
  function dayHeading(date: string, today: string) {
    const instant = new Date(`${date}T00:00:00Z`)
    const label = new Intl.DateTimeFormat(page.props.locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
      timeZone: 'UTC',
    }).format(instant)
    if (date === today) return t('activity.days.today', { date: label })
    if (Date.parse(today) - instant.getTime() === DAY_IN_MS) {
      return t('activity.days.yesterday', { date: label })
    }
    return label.charAt(0).toLocaleUpperCase(page.props.locale) + label.slice(1)
  }

  /**
   * "Hors limites" for a value, "Min hors limites" or "Min et max hors
   * limites" for a group of measures.
   */
  function markLabel(status: Exclude<TargetStatus, 'on_target'>, bound: StatusBound) {
    return bound ? t(`activity.status.${bound}.${status}`) : statusLabel(status)
  }

  return { dayHeading, markLabel }
}
