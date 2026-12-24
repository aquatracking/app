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

  /**
   * The target range of a tile, as "cible 24 à 26", "cible ≤ 25" or
   * "cible ≥ 5", else "Sans plage cible": alert limits alone are not one
   * (docs/features/19-interface-redesign.md, "Tableau de bord").
   */
  function targetLabel({ targetMin, targetMax }: TargetRange, decimals: number) {
    const range =
      targetMin !== null && targetMax !== null
        ? t('target_ranges.range.from_to', {
            min: formatValue(targetMin, decimals),
            max: formatValue(targetMax, decimals),
          })
        : boundsLabel(targetMin, targetMax, decimals)
    return range === null
      ? t('target_ranges.no_target')
      : t('target_ranges.summary.target', { range })
  }

  function hasBounds(range: TargetRange) {
    return Object.values(range).some((bound) => bound !== null)
  }

  function statusLabel(status: TargetStatus) {
    return t(`target_ranges.status.${status}`)
  }

  return { boundsLabel, summary, targetLabel, hasBounds, statusLabel }
}
