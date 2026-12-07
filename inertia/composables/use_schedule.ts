import { Clock, Hourglass } from '@lucide/vue'
import { useI18n } from '~/composables/use_i18n'

export interface Schedule {
  measureEveryDays: number | null
  staleAfterDays: number | null
}

export type DueStatus = 'due' | 'stale'

/**
 * Levels of a tracked measure, the most serious first: the order of the
 * "To do" list and of the cards of the home page.
 */
export const DUE_STATUSES = ['stale', 'due'] as const

/**
 * Icon of each level, distinct from those of the statuses and of the
 * sensors (docs/features/14-measure-schedule.md).
 */
export const DUE_ICONS = { due: Clock, stale: Hourglass } as const

/**
 * Labels of the schedule and of the level of a tracked measure, in the
 * language of the user.
 */
export function useSchedule() {
  const { t } = useI18n()

  /**
   * The durations of a schedule, as "tous les 7 jours · périmée après 14
   * jours", null without any.
   */
  function summary({ measureEveryDays, staleAfterDays }: Schedule) {
    const parts = [
      measureEveryDays !== null && t('schedule.summary.every', { days: measureEveryDays }),
      staleAfterDays !== null && t('schedule.summary.stale', { days: staleAfterDays }),
    ].filter(Boolean)
    return parts.length > 0 ? parts.join(' · ') : null
  }

  function hasDurations(schedule: Schedule) {
    return schedule.measureEveryDays !== null || schedule.staleAfterDays !== null
  }

  /**
   * Whether two schedules have the same durations, a missing one being a
   * value like another.
   */
  function sameSchedule(one: Schedule, other: Schedule) {
    return (
      one.measureEveryDays === other.measureEveryDays && one.staleAfterDays === other.staleAfterDays
    )
  }

  function dueLabel(status: DueStatus) {
    return t(`schedule.status.${status}`)
  }

  return { summary, hasDurations, sameSchedule, dueLabel }
}
