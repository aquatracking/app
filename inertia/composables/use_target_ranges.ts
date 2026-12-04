import { CircleCheck, OctagonAlert, TriangleAlert } from '@lucide/vue'
import { useI18n } from '~/composables/use_i18n'
import { useMeasures } from '~/composables/use_measures'

export interface TargetRange {
  alertMin: number | null
  targetMin: number | null
  targetMax: number | null
  alertMax: number | null
}

export type TargetStatus = 'on_target' | 'watch' | 'alert'

/**
 * Icon of each status: the colour is never the only information
 * (docs/features/10-target-ranges.md).
 */
export const STATUS_ICONS = {
  on_target: CircleCheck,
  watch: TriangleAlert,
  alert: OctagonAlert,
} as const

/**
 * Tailwind classes of the colour of each status (inertia/css/app.css): the
 * text, and a badge tinted like the "destructive" one of shadcn-vue.
 */
export const STATUS_COLORS = {
  on_target: {
    text: 'text-status-on-target',
    badge: 'bg-status-on-target/10 text-status-on-target dark:bg-status-on-target/20',
  },
  watch: {
    text: 'text-status-watch',
    badge: 'bg-status-watch/10 text-status-watch dark:bg-status-watch/20',
  },
  alert: {
    text: 'text-status-alert',
    badge: 'bg-status-alert/10 text-status-alert dark:bg-status-alert/20',
  },
} as const

/**
 * Labels of target ranges and statuses, in the language of the user.
 */
export function useTargetRanges() {
  const { t } = useI18n()
  const { formatValue } = useMeasures()

  /**
   * Two bounds as "25–26", "≤ 0,1" or "≥ 6", null without any.
   */
  function boundsLabel(min: number | null, max: number | null, decimals: number) {
    const format = (value: number) => formatValue(value, decimals)
    if (min !== null && max !== null) {
      return t('target_ranges.range.between', { min: format(min), max: format(max) })
    }
    if (max !== null) {
      return t('target_ranges.range.at_most', { max: format(max) })
    }
    if (min !== null) {
      return t('target_ranges.range.at_least', { min: format(min) })
    }
    return null
  }

  /**
   * The target range and alert limits of a measure type, as
   * "cible 25–26 · alerte 24–28 °C", null without any bound.
   */
  function summary(range: TargetRange, measureType: { decimals: number; unit: string }) {
    const target = boundsLabel(range.targetMin, range.targetMax, measureType.decimals)
    const alert = boundsLabel(range.alertMin, range.alertMax, measureType.decimals)
    const parts = [
      target && t('target_ranges.summary.target', { range: target }),
      alert && t('target_ranges.summary.alert', { range: alert }),
    ].filter(Boolean)
    if (parts.length === 0) {
      return null
    }
    return `${parts.join(' · ')}${measureType.unit ? ` ${measureType.unit}` : ''}`
  }

  function hasBounds(range: TargetRange) {
    return Object.values(range).some((bound) => bound !== null)
  }

  function statusLabel(status: TargetStatus) {
    return t(`target_ranges.status.${status}`)
  }

  return { boundsLabel, summary, hasBounds, statusLabel }
}
