import type { Component } from 'vue'
import { usePage } from '@inertiajs/vue3'
import {
  Droplets,
  FlaskConical,
  GlassWater,
  PawPrint,
  Scissors,
  StickyNote,
  TestTubeDiagonal,
  Wrench,
} from '@lucide/vue'
import type { Data } from '@generated/data'
import { useI18n } from '~/composables/use_i18n'

/**
 * Choice of the "Add" window that is not a category of the log: a
 * reading (docs/features/13-log.md).
 */
export const READING_CHOICE = 'reading'

/**
 * Icons of the categories of the log, and of the reading in the "Add"
 * window.
 */
export const LOG_ICONS: Record<string, Component> = {
  [READING_CHOICE]: TestTubeDiagonal,
  water_change: Droplets,
  top_off: GlassWater,
  product: FlaskConical,
  maintenance: Wrench,
  pruning: Scissors,
  note: StickyNote,
  inhabitants: PawPrint,
}

/**
 * Most decimals of a volume or a dose.
 */
const QUANTITY_DECIMALS = 2

/**
 * Largest volume accepted, as the server checks it.
 */
const VOLUME_MAX = 999_999.99

/**
 * A positive decimal number with a comma or a point as separator, as
 * the server accepts a volume.
 */
const QUANTITY = /^(\d+([.,]\d*)?|[.,]\d+)$/

/**
 * What is entered in the form of an entry, kept by the "Edit" window
 * when the category changes.
 */
export interface LogEntryDraft {
  volume: string
  productName: string
  dose: string
  doseUnit: string
  task: string
  /**
   * Fields of an "inhabitants" entry (docs/features/17-population.md).
   */
  inhabitantId: string
  movement: string
  quantity: string
  comment: string
  /**
   * Dose and unit the choice of a product pre-filled, empty when none.
   */
  prefilled: { dose: string; doseUnit: string }
}

/**
 * The volume a text of the form stands for, null when the server would
 * refuse it: not a number, not above 0, too large or with too many
 * decimals.
 */
export function parseVolume(text: string) {
  const entered = text.trim()
  if (!QUANTITY.test(entered)) return null
  const [, fraction = ''] = entered.split(/[.,]/)
  const liters = Number(entered.replace(',', '.'))
  return liters > 0 &&
    liters <= VOLUME_MAX &&
    fraction.replace(/0+$/, '').length <= QUANTITY_DECIMALS
    ? liters
    : null
}

/**
 * Labels and formatting of the entries of the log, in the language and
 * time zone of the user (docs/features/13-log.md).
 */
export function useLog() {
  const page = usePage()
  const { t } = useI18n()

  function categoryLabel(code: string) {
    return code === READING_CHOICE ? t('log.reading') : t(`log.categories.${code}`)
  }

  /**
   * A volume or a dose, without forced trailing zeros: "5,5" in French,
   * "5.5" in English.
   */
  function formatQuantity(value: number) {
    return new Intl.NumberFormat(page.props.locale, {
      maximumFractionDigits: QUANTITY_DECIMALS,
    }).format(value)
  }

  /**
   * A volume or a dose to put back in a field of the form: no thousands
   * separator, the decimal separator of the language.
   */
  function inputQuantity(value: number | null) {
    return value === null
      ? ''
      : new Intl.NumberFormat(page.props.locale, {
          maximumFractionDigits: QUANTITY_DECIMALS,
          useGrouping: false,
        }).format(value)
  }

  /**
   * The fields of the form of an entry, empty for a new one.
   */
  function entryDraft(entry?: Data.LogEntry): LogEntryDraft {
    return {
      volume: inputQuantity(entry?.volumeLiters ?? null),
      productName: entry?.productName ?? '',
      dose: inputQuantity(entry?.dose ?? null),
      doseUnit: entry?.doseUnit ?? '',
      task: entry?.task ?? '',
      inhabitantId: entry?.inhabitantId ?? '',
      movement: entry?.movement ?? '',
      quantity:
        entry?.quantity === null || entry?.quantity === undefined ? '' : String(entry.quantity),
      comment: entry?.comment ?? '',
      prefilled: { dose: '', doseUnit: '' },
    }
  }

  /**
   * Label of a unit of dose, agreed with the number: "1 goutte",
   * "3 gouttes".
   */
  function unitLabel(unit: string, count: number) {
    return t(`log.units.${unit}`, { count })
  }

  /**
   * Share of the net volume of the vivarium a water change renews, as
   * LogEntry.waterChangePercent computes it for a saved entry: whole
   * percent, half rounded up, 0 below 1 %, null without volume.
   */
  function waterChangePercent(volumeLiters: number, vivariumVolumeLiters: number | null) {
    if (vivariumVolumeLiters === null) return null
    const changed = Math.round(volumeLiters * 100)
    const total = Math.round(vivariumVolumeLiters * 10)
    return changed * 10 < total ? 0 : Math.floor((changed * 20 + total) / (total * 2))
  }

  /**
   * "33 %", or "< 1 %" for 0.
   */
  function percentLabel(percent: number) {
    return percent === 0 ? t('log.percent_below_one') : t('log.percent', { percent })
  }

  /**
   * The fields of an entry on one line: "20 L · 33 %", "1,5 L",
   * "Easy-Life Profito · 5 mL", "Rinçage du préfiltre". Null without any.
   * The share of a water change is computed by the server; 0 stands for
   * less than 1 %.
   */
  function entryDetails(entry: Data.LogEntry) {
    const parts: string[] = []
    if (entry.productName !== null) parts.push(entry.productName)
    if (entry.task !== null) parts.push(entry.task)
    if (entry.volumeLiters !== null) {
      parts.push(t('log.volume', { volume: formatQuantity(entry.volumeLiters) }))
    }
    if (entry.waterChangePercent !== null) {
      parts.push(percentLabel(entry.waterChangePercent))
    }
    if (entry.dose !== null && entry.doseUnit !== null) {
      parts.push(`${formatQuantity(entry.dose)} ${unitLabel(entry.doseUnit, entry.dose)}`)
    }
    return parts.length > 0 ? parts.join(' · ') : null
  }

  /**
   * The local day of an instant, as the header of a day of the log:
   * "Jeudi 3 décembre 2026".
   */
  function dayLabel(iso: string) {
    const label = new Intl.DateTimeFormat(page.props.locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: page.props.timezone,
    }).format(new Date(iso))
    return label.charAt(0).toLocaleUpperCase(page.props.locale) + label.slice(1)
  }

  function timeLabel(iso: string) {
    return new Intl.DateTimeFormat(page.props.locale, {
      timeStyle: 'short',
      timeZone: page.props.timezone,
    }).format(new Date(iso))
  }

  return {
    categoryLabel,
    formatQuantity,
    inputQuantity,
    entryDraft,
    unitLabel,
    entryDetails,
    waterChangePercent,
    percentLabel,
    dayLabel,
    timeLabel,
  }
}
