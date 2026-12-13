import type { I18n } from '@adonisjs/i18n'
import type { DoseUnit, LogCategory, Movement } from '#catalog/log_categories'
import type { Period, Recurrence } from '#models/recurring_task'

/**
 * The template of a recurring task or a planned entry: what the log
 * entry that completes it will be (docs/CONTEXT.md, "Modèle").
 */
export interface Template {
  category: LogCategory
  volumeLiters: number | null
  productName: string | null
  dose: number | null
  doseUnit: DoseUnit | null
  task: string | null
  inhabitantId: string | null
  movement: Movement | null
  quantity: number | null
  comment: string | null
  /**
   * The inhabitant it names, preloaded (docs/features/17-population.md).
   */
  inhabitant?: { displayName: string } | null
}

/**
 * A volume or a dose in the language of the user, without forced
 * trailing zeros.
 */
function quantity(value: number, i18n: I18n) {
  return new Intl.NumberFormat(i18n.locale, { maximumFractionDigits: 2 }).format(value)
}

/**
 * The title of a template, computed, never entered
 * (docs/features/15-routine.md, "Modèle"): "Changement d'eau · 15 L",
 * "Easy-Life Profito · 5 mL", the task of a maintenance, for the
 * inhabitants the movement, else the category, then the inhabitant and
 * the quantity it has ("Comptage · Crevettes", "Arrivée · Néon bleu · 5",
 * docs/features/17-population.md), else the label of the category.
 */
export function templateTitle(template: Template, i18n: I18n) {
  const label = i18n.t(`log.categories.${template.category}`)
  switch (template.category) {
    case 'water_change':
    case 'top_off':
      return template.volumeLiters === null
        ? label
        : `${label} · ${i18n.t('log.volume', { volume: quantity(template.volumeLiters, i18n) })}`
    case 'product': {
      const name = template.productName ?? label
      return template.dose === null || template.doseUnit === null
        ? name
        : `${name} · ${quantity(template.dose, i18n)} ${i18n.t(`log.units.${template.doseUnit}`, { count: template.dose })}`
    }
    case 'maintenance':
      return template.task ?? label
    case 'inhabitants':
      return [
        template.movement ? i18n.t(`population.movements.${template.movement}`) : label,
        template.inhabitant?.displayName,
        template.quantity === null ? undefined : quantity(template.quantity, i18n),
      ]
        .filter((part) => part !== undefined)
        .join(' · ')
    default:
      return label
  }
}

/**
 * Name of an ISO day of the week (1 is Monday) in the language of the
 * user: the 1st of January 2024 was a Monday.
 */
function weekdayName(weekday: number, locale: string) {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2024, 0, weekday))
  )
}

function dayMonth(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

/**
 * The summary of a recurrence, written out in the language of the user
 * (docs/features/15-routine.md, "Récurrence"): "Chaque mardi et
 * vendredi", "Tous les 2 mois, le 15", "Chaque mois, le dernier
 * dimanche", the days of the week from Monday to Sunday; with its
 * period when it has an end: "Tous les jours, du 10 au 14 décembre".
 * inertia/composables/use_routine.ts writes it the same way in the
 * window being filled.
 */
export function recurrenceSummary(recurrence: Recurrence, period: Period | null, i18n: I18n) {
  const { locale } = i18n
  const { interval } = recurrence
  let summary: string
  if (recurrence.frequency === 'day') {
    summary = i18n.t('routine.summary.day', { interval })
  } else if (recurrence.frequency === 'week') {
    const days = new Intl.ListFormat(locale, { type: 'conjunction' }).format(
      [...(recurrence.weekdays ?? [])].sort((a, b) => a - b).map((day) => weekdayName(day, locale))
    )
    summary = i18n.t('routine.summary.week', { interval, days })
  } else {
    const day =
      recurrence.monthDay !== null
        ? i18n.t('routine.summary.month_day', { day: recurrence.monthDay })
        : i18n.t('routine.summary.month_rank', {
            rank: i18n.t(`routine.ranks.${recurrence.monthWeek}`),
            weekday: weekdayName(recurrence.weekdays![0], locale),
          })
    summary = i18n.t('routine.summary.month', { interval, day })
  }
  if (!period?.endsOn) {
    return summary
  }
  const sameMonth = period.startsOn.slice(0, 7) === period.endsOn.slice(0, 7)
  return i18n.t(sameMonth ? 'routine.summary.period_same_month' : 'routine.summary.period', {
    summary,
    from: dayMonth(period.startsOn, locale),
    to: dayMonth(period.endsOn, locale),
    fromDay: Number(period.startsOn.slice(8)),
    toDay: Number(period.endsOn.slice(8)),
  })
}
