import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { useNow } from '~/composables/use_now'
import { useI18n } from '~/composables/use_i18n'
import { daysBetween } from '~/composables/use_routine'
import { dateIn } from '~/composables/use_vivarium'

/**
 * An inhabitant as the form of a log entry lists it.
 */
export type InhabitantOption = Data.Inhabitant.Variants['forOption']

/**
 * Movements of an "inhabitants" entry (docs/features/17-population.md),
 * in the order they are offered.
 */
export const MOVEMENTS = ['arrival', 'birth', 'death', 'removal', 'census'] as const

/**
 * Labels of the population (docs/features/17-population.md), in the
 * language of the user.
 */
export function usePopulation() {
  const page = usePage()
  const { t } = useI18n()
  const now = useNow()

  function formatCount(count: number) {
    return new Intl.NumberFormat(page.props.locale).format(count)
  }

  /**
   * The number of an inhabitant: "12", or "≈ 30" when it is not counted.
   */
  function countLabel(inhabitant: { count: number; counted: boolean }) {
    return inhabitant.counted
      ? formatCount(inhabitant.count)
      : t('population.estimate', { count: formatCount(inhabitant.count) })
  }

  function movementLabel(movement: string) {
    return t(`population.movements.${movement}`)
  }

  /**
   * A change of a number, signed: "+2", "−3".
   */
  function formatDifference(difference: number) {
    return `${difference < 0 ? '−' : '+'}${formatCount(Math.abs(difference))}`
  }

  /**
   * The last change of the number of an inhabitant, in days of the
   * calendar of the user: "+1 il y a 30 j", "compté aujourd'hui".
   */
  function lastChangeLabel({
    occurredAt,
    difference,
  }: NonNullable<Data.Inhabitant.Variants['forRegister']['lastChange']>) {
    const { timezone } = page.props
    const days = daysBetween(dateIn(Date.parse(occurredAt), timezone), dateIn(now.value, timezone))
    return t('population.last_change.when', {
      change:
        difference === null ? t('population.last_change.counted') : formatDifference(difference),
      days: Math.max(0, days),
    })
  }

  /**
   * What an entry says of the number: "12", "tout" for a removal without
   * number, "10 · écart −2" for a count with a difference. Null for a
   * birth or a death without number.
   */
  function quantityDetails(
    entry: Pick<Data.LogEntry, 'movement' | 'quantity' | 'difference'>
  ): string | null {
    const parts: string[] = []
    if (entry.quantity !== null) parts.push(formatCount(entry.quantity))
    else if (entry.movement === 'removal') parts.push(t('population.all'))
    if (entry.difference !== null) {
      parts.push(t('population.difference', { difference: formatDifference(entry.difference) }))
    }
    return parts.length > 0 ? parts.join(' · ') : null
  }

  /**
   * The movement of an entry and its number: "Arrivée · 12",
   * "Retrait · tout", "Comptage · 10 · écart −2".
   */
  function movementDetails(entry: Pick<Data.LogEntry, 'movement' | 'quantity' | 'difference'>) {
    const quantity = quantityDetails(entry)
    const movement = entry.movement ? movementLabel(entry.movement) : ''
    return quantity ? `${movement} · ${quantity}` : movement
  }

  /**
   * The local date of an instant, in full: "3 décembre 2026".
   */
  function longDate(iso: string) {
    return new Intl.DateTimeFormat(page.props.locale, {
      dateStyle: 'long',
      timeZone: page.props.timezone,
    }).format(new Date(iso))
  }

  return {
    formatCount,
    formatDifference,
    lastChangeLabel,
    countLabel,
    movementLabel,
    quantityDetails,
    movementDetails,
    longDate,
  }
}
