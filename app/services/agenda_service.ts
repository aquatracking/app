import type { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import type { I18n } from '@adonisjs/i18n'
import type Vivarium from '#models/vivarium'
import type PlannedEntry from '#models/planned_entry'
import type RecurringTask from '#models/recurring_task'
import { templateTitle } from '#helpers/routine_labels'
import { RoutineService } from '#services/routine_service'
import {
  TrackedMeasureService,
  type MeasureOverview,
  type ScheduledMeasure,
} from '#services/tracked_measure_service'
import {
  addDays,
  daysBetween,
  dueMarkOf,
  firstOccurrence,
  occurrences,
  type DueMark,
  type TaskState,
} from '#models/recurring_task'

/**
 * Who looks at the routine, and when: the dates are compared in their
 * time zone (docs/features/15-routine.md, "Échéance"), the titles are in
 * their language, for their order.
 */
export interface Viewer {
  timezone: string
  now: DateTime
  i18n: I18n
}

/**
 * A recurring task with where it stands for the viewer, and its title.
 */
export interface TaskView {
  task: RecurringTask
  state: TaskState & { lastDoneOn: string | null }
  mark: DueMark | null
  title: string
}

/**
 * A planned entry with its mark for the viewer, none without date, and
 * its title.
 */
export interface PlannedView {
  entry: PlannedEntry
  mark: DueMark | null
  title: string
}

/**
 * The routine, the planned entries and the scheduled tracked measures of
 * a vivarium in service, read for a viewer.
 */
export interface VivariumRoutine {
  vivarium: Vivarium
  tasks: TaskView[]
  planned: PlannedView[]
  measures: ScheduledMeasure[]
}

/**
 * A line of the agenda (docs/features/15-routine.md, "Onglet Agenda"): a
 * recurring task at its due date, one of its projections, a planned
 * entry, a tracked measure due or stale ("To do"), or the tracked
 * measures of a vivarium due on a day, without level yet.
 */
export type AgendaItem =
  | { kind: 'recurring'; vivarium: Vivarium; view: TaskView }
  | { kind: 'projection'; vivarium: Vivarium; view: TaskView }
  | { kind: 'planned'; vivarium: Vivarium; view: PlannedView }
  | { kind: 'measure'; vivarium: Vivarium; measure: ScheduledMeasure; staleInDays: number | null }
  | { kind: 'measures'; vivarium: Vivarium; codes: string[] }

/**
 * A day of the agenda, with its number of days after today: 1 for
 * tomorrow.
 */
export interface AgendaDay {
  date: string
  offset: number
  items: AgendaItem[]
}

/**
 * What the home page and "list_vivariums" tell of the routine of a
 * vivarium in service: its tasks and planned entries due, the most overdue
 * first (docs/features/15-routine.md, "Accueil").
 */
export interface RoutineOverview {
  dueTasks: DueTask[]
}

export interface DueTask {
  kind: 'recurring' | 'planned'
  id: string
  title: string
  dueOn: string
  mark: DueMark
}

/**
 * Days of the week of the agenda, from tomorrow: "Later" starts after
 * them.
 */
const WEEK_DAYS = 7

/**
 * Adds a line to a day of the agenda: the lines of a vivarium are in the
 * order of their rank, then of their title.
 */
type AddLine = (date: string, rank: number, title: string, item: AgendaItem) => void
const RANKS = { planned: 0, recurring: 1, projection: 2, measures: 3 }

/**
 * The agenda and what is due (docs/features/15-routine.md): computed for
 * a viewer at the instant of the request, from the recurring tasks with
 * their last linked entry, the planned entries and the last value of the
 * tracked measures, in a constant number of queries whatever the number
 * of vivariums, of tasks and of days (docs/data-model.md). Only the
 * vivariums in service have due dates.
 */
@inject()
export class AgendaService {
  constructor(
    protected routineService: RoutineService,
    protected trackedMeasureService: TrackedMeasureService
  ) {}

  today(viewer: Viewer) {
    return viewer.now.setZone(viewer.timezone).toISODate()!
  }

  /**
   * The routine of the vivariums for the viewer: three queries. The
   * planned entries are those dated up to "until" when given, all of
   * them otherwise; the tracked measures, those of the overviews when
   * already computed, none for an archived vivarium, which has no due
   * date: the agenda and what is due leave it out.
   */
  async routines(
    vivariums: Vivarium[],
    viewer: Viewer,
    options: { until?: string; overviews?: Map<string, MeasureOverview> } = {}
  ): Promise<VivariumRoutine[]> {
    if (vivariums.length === 0) {
      return []
    }
    const ids = vivariums.map(({ id }) => id)
    const tasks = await this.routineService.recurringTasks(ids)
    const planned = await this.routineService.plannedEntries(ids, { until: options.until })
    const overviews =
      options.overviews ?? (await this.trackedMeasureService.overviews(vivariums, viewer.now))
    const today = this.today(viewer)
    return vivariums.map((vivarium) => ({
      vivarium,
      tasks: tasks
        .filter((task) => task.vivariumId === vivarium.id)
        .map((task) => this.taskView(task, viewer, today)),
      planned: planned
        .filter((entry) => entry.vivariumId === vivarium.id)
        .map((entry) => this.plannedView(entry, viewer, today)),
      measures: overviews.get(vivarium.id)?.scheduled ?? [],
    }))
  }

  taskView(task: RecurringTask, viewer: Viewer, today = this.today(viewer)): TaskView {
    const state = task.stateIn(viewer.timezone, viewer.now)
    return {
      task,
      state,
      mark: state.dueOn ? dueMarkOf(state.dueOn, today) : null,
      title: templateTitle(task, viewer.i18n),
    }
  }

  plannedView(entry: PlannedEntry, viewer: Viewer, today = this.today(viewer)): PlannedView {
    const dueOn = entry.dueDate
    return {
      entry,
      mark: dueOn ? dueMarkOf(dueOn, today) : null,
      title: templateTitle(entry, viewer.i18n),
    }
  }

  /**
   * The tasks of the "Routine" tab: those in progress by due date, then
   * by title; then the ended ones, the most recently ended first.
   */
  routineOrder(tasks: TaskView[], viewer: Viewer) {
    const title = (one: TaskView, other: TaskView) =>
      one.title.localeCompare(other.title, viewer.i18n.locale)
    const inProgress = tasks
      .filter(({ state }) => !state.ended)
      .sort((one, other) => one.state.dueOn!.localeCompare(other.state.dueOn!) || title(one, other))
    const ended = tasks
      .filter(({ state }) => state.ended)
      .sort(
        (one, other) =>
          (other.state.endedOn ?? '').localeCompare(one.state.endedOn ?? '') || title(one, other)
      )
    return [...inProgress, ...ended]
  }

  /**
   * The tasks of the "Routine" tab of an archived vivarium, which has no
   * due date: all of them by title.
   */
  titleOrder(tasks: TaskView[], viewer: Viewer) {
    return [...tasks].sort((one, other) => one.title.localeCompare(other.title, viewer.i18n.locale))
  }

  /**
   * The planned entries of the "Planned" tab: those with a date, by date
   * then by title; then those without date, the most recent first.
   */
  plannedOrder(planned: PlannedView[], viewer: Viewer) {
    const dated = planned
      .filter(({ entry }) => entry.dueDate !== null)
      .sort(
        (one, other) =>
          one.entry.dueDate!.localeCompare(other.entry.dueDate!) ||
          one.title.localeCompare(other.title, viewer.i18n.locale)
      )
    const undated = planned
      .filter(({ entry }) => entry.dueDate === null)
      .sort((one, other) => this.compareCreation(one, other))
    return [...dated, ...undated]
  }

  /**
   * The "Planned" section of the population (docs/features/17-population.md,
   * "Prévu d'un habitant"): the recurring tasks in progress and the
   * planned entries of the routine that "keep" retains, by next due date
   * (task) or date (planned entry), the closest first, then the planned
   * entries without date; by title on a tie.
   */
  plannedFor(
    { vivarium, tasks, planned }: VivariumRoutine,
    viewer: Viewer,
    keep: (template: RecurringTask | PlannedEntry) => boolean
  ): AgendaItem[] {
    const lines = [
      ...tasks
        .filter(({ task, state }) => !state.ended && keep(task))
        .map((view) => ({
          item: { kind: 'recurring' as const, vivarium, view },
          dueOn: view.state.dueOn,
        })),
      ...planned
        .filter(({ entry }) => keep(entry))
        .map((view) => ({
          item: { kind: 'planned' as const, vivarium, view },
          dueOn: view.entry.dueDate,
        })),
    ]
    return lines
      .sort(
        (one, other) =>
          Number(one.dueOn === null) - Number(other.dueOn === null) ||
          (one.dueOn ?? '').localeCompare(other.dueOn ?? '') ||
          one.item.view.title.localeCompare(other.item.view.title, viewer.i18n.locale)
      )
      .map(({ item }) => item)
  }

  /**
   * Whether the agenda of the vivariums is empty
   * (docs/features/19-interface-redesign.md, "Onglet Agenda"): nothing
   * due, coming up nor without date. A task in progress and a tracked
   * measure with a due date always have a line, whatever their date.
   */
  isEmpty(routines: VivariumRoutine[], viewer: Viewer) {
    return (
      this.due(routines, viewer).length === 0 &&
      !routines.some(
        ({ tasks, planned, measures }) =>
          tasks.some(({ state }) => !state.ended) ||
          planned.length > 0 ||
          measures.some(({ dueAt }) => dueAt !== null)
      )
    )
  }

  /**
   * What is due ("To do"): the tasks and planned entries overdue, the
   * most overdue first, then those of today, by title; then the tracked
   * measures stale, then due, each vivarium by name, in the order of its
   * tracked measures, then those due later today, at the instant of their
   * due date: they would be on no line until then, the days of the agenda
   * starting tomorrow. A due one that will be stale has the number of days
   * until then.
   */
  due(routines: VivariumRoutine[], viewer: Viewer): AgendaItem[] {
    const byName = this.byName(routines)
    const dated = byName
      .flatMap(({ vivarium, tasks, planned }) => [
        ...tasks.map((view) => ({ kind: 'recurring' as const, vivarium, view })),
        ...planned.map((view) => ({ kind: 'planned' as const, vivarium, view })),
      ])
      .filter(({ view }) => view.mark !== null && view.mark.status !== 'upcoming')
      .sort((one, other) => this.compareDue(one, other, viewer))
    const today = this.today(viewer)
    const measures = (status: 'stale' | 'due' | null) =>
      byName.flatMap(({ vivarium, measures: scheduled }) =>
        scheduled
          .filter(
            (measure) =>
              measure.dueStatus === status &&
              (status !== null ||
                (measure.dueAt !== null &&
                  measure.dueAt.setZone(viewer.timezone).toISODate() === today))
          )
          .map((measure) => ({
            kind: 'measure' as const,
            vivarium,
            measure,
            staleInDays:
              status === 'due' && measure.staleAt
                ? this.daysFrom(today, measure.staleAt, viewer)
                : null,
          }))
      )
    return [...dated, ...measures('stale'), ...measures('due'), ...measures(null)]
  }

  /**
   * The number of the "To do" and "Agenda" entries of the navigation
   * (docs/features/19-interface-redesign.md, "Nombre dû"): what is due,
   * without the tracked measures due later today. As many queries
   * whatever the number of vivariums.
   */
  async dueCount(vivariums: Vivarium[], viewer: Viewer) {
    const routines = await this.routines(vivariums, viewer, { until: this.today(viewer) })
    return this.due(routines, viewer).filter(
      (item) => item.kind !== 'measure' || item.measure.dueStatus !== null
    ).length
  }

  /**
   * The days of the agenda from one local date to another, included, that
   * have a line: in each, the planned entries of that day, the recurring
   * tasks due that day, the projections of that day, each by title, then
   * the tracked measures due that day without level yet, on one line;
   * grouped by vivarium, by name. A projection is a date of the
   * recurrence after the next due date and after today; none after the
   * end of a task, nor for an ended task.
   */
  days(routines: VivariumRoutine[], viewer: Viewer, from: string, to: string): AgendaDay[] {
    const today = this.today(viewer)
    return this.byDay(routines, viewer, ({ vivarium, tasks, planned, measures }, addLine) => {
      const add: AddLine = (date, ...line) => {
        if (date >= from && date <= to) {
          addLine(date, ...line)
        }
      }
      for (const view of planned) {
        const dueOn = view.entry.dueDate
        if (dueOn && dueOn > today) {
          add(dueOn, RANKS.planned, view.title, { kind: 'planned', vivarium, view })
        }
      }
      for (const view of tasks) {
        const { dueOn } = view.state
        if (dueOn === null) {
          continue
        }
        if (dueOn > today) {
          add(dueOn, RANKS.recurring, view.title, { kind: 'recurring', vivarium, view })
        }
        const after = addDays(dueOn > today ? dueOn : today, 1)
        for (const date of occurrences(
          view.task.recurrence,
          view.task.period,
          after > from ? after : from
        )) {
          if (date > to) {
            break
          }
          add(date, RANKS.projection, view.title, { kind: 'projection', vivarium, view })
        }
      }
      for (const [date, codes] of this.upcomingMeasures(measures, viewer)) {
        add(date, RANKS.measures, '', { kind: 'measures', vivarium, codes })
      }
    })
  }

  /**
   * The next 7 days of the agenda, from tomorrow
   * (docs/features/19-interface-redesign.md, "Onglet Agenda"): every
   * occurrence, projections included.
   */
  week(routines: VivariumRoutine[], viewer: Viewer) {
    const today = this.today(viewer)
    return this.days(routines, viewer, addDays(today, 1), addDays(today, WEEK_DAYS))
  }

  /**
   * "Later", after the next 7 days, without limit: the next date only of
   * each thing (docs/features/19-interface-redesign.md, "Onglet
   * Agenda"). A recurring task has its first date after the week, from
   * its due date on, even when it is overdue or has lines in the week: its
   * due date itself, or a projection; none once the task ends before.
   */
  later(routines: VivariumRoutine[], viewer: Viewer) {
    const weekEnd = addDays(this.today(viewer), WEEK_DAYS)
    return this.byDay(routines, viewer, ({ vivarium, tasks, planned, measures }, add) => {
      for (const view of planned) {
        const dueOn = view.entry.dueDate
        if (dueOn && dueOn > weekEnd) {
          add(dueOn, RANKS.planned, view.title, { kind: 'planned', vivarium, view })
        }
      }
      for (const view of tasks) {
        const { dueOn } = view.state
        if (dueOn === null) {
          continue
        }
        if (dueOn > weekEnd) {
          add(dueOn, RANKS.recurring, view.title, { kind: 'recurring', vivarium, view })
          continue
        }
        const { recurrence, period } = view.task
        const next = firstOccurrence(recurrence, period, addDays(weekEnd, 1))
        if (next) {
          add(next, RANKS.projection, view.title, { kind: 'projection', vivarium, view })
        }
      }
      for (const [date, codes] of this.upcomingMeasures(measures, viewer)) {
        if (date > weekEnd) {
          add(date, RANKS.measures, '', { kind: 'measures', vivarium, codes })
        }
      }
    })
  }

  /**
   * The planned entries without date of the vivariums, the most recent
   * first.
   */
  undated(routines: VivariumRoutine[]): AgendaItem[] {
    return routines
      .flatMap(({ vivarium, planned }) =>
        planned
          .filter(({ entry }) => entry.dueDate === null)
          .map((view) => ({ kind: 'planned' as const, vivarium, view }))
      )
      .sort((one, other) => this.compareCreation(one.view, other.view))
  }

  /**
   * The overview of the routine of each vivarium in service, from the
   * overviews of its tracked measures: two more queries whatever the
   * number of vivariums. The planned entries read are those dated up to
   * today.
   */
  async overviews(
    vivariums: Vivarium[],
    viewer: Viewer,
    measureOverviews: Map<string, MeasureOverview>
  ) {
    const routines = await this.routines(vivariums, viewer, {
      until: this.today(viewer),
      overviews: measureOverviews,
    })
    return new Map<string, RoutineOverview>(
      routines.map((routine) => [
        routine.vivarium.id,
        {
          dueTasks: this.due([routine], viewer).flatMap((item) =>
            item.kind === 'recurring' || item.kind === 'planned'
              ? [
                  {
                    kind: item.kind,
                    id: item.kind === 'recurring' ? item.view.task.id : item.view.entry.id,
                    title: item.view.title,
                    dueOn:
                      item.kind === 'recurring' ? item.view.state.dueOn! : item.view.entry.dueDate!,
                    mark: item.view.mark!,
                  },
                ]
              : []
          ),
        },
      ])
    )
  }

  /**
   * The vivariums of the "To do" list of the home page
   * (docs/features/15-routine.md, docs/features/14-measure-schedule.md):
   * those with a task or a planned entry due, a stale type or a type to
   * measure; the ones with something overdue or a stale type first, each
   * group in the order given, by name.
   */
  todo(
    vivariums: Vivarium[],
    measureOverviews: Map<string, MeasureOverview>,
    routineOverviews: Map<string, RoutineOverview>
  ) {
    const urgent = (vivarium: Vivarium) =>
      measureOverviews.get(vivarium.id)!.staleTypes.length > 0 ||
      (routineOverviews.get(vivarium.id)?.dueTasks ?? []).some(
        ({ mark }) => mark.status === 'overdue'
      )
    const due = (vivarium: Vivarium) =>
      measureOverviews.get(vivarium.id)!.dueTypes.length > 0 ||
      (routineOverviews.get(vivarium.id)?.dueTasks.length ?? 0) > 0
    return [
      ...vivariums.filter(urgent),
      ...vivariums.filter((vivarium) => !urgent(vivarium) && due(vivarium)),
    ]
  }

  /**
   * Number of local days from a date to the day of an instant.
   */
  private daysFrom(date: string, instant: DateTime, viewer: Viewer) {
    return daysBetween(date, instant.setZone(viewer.timezone).toISODate()!)
  }

  /**
   * The lines of the vivariums by date: in each day, grouped by vivarium,
   * by name, then by rank, then by title.
   */
  private byDay(
    routines: VivariumRoutine[],
    viewer: Viewer,
    linesOf: (routine: VivariumRoutine, add: AddLine) => void
  ): AgendaDay[] {
    const today = this.today(viewer)
    const days = new Map<string, AgendaItem[]>()
    for (const routine of this.byName(routines)) {
      const lines = new Map<string, { rank: number; title: string; item: AgendaItem }[]>()
      linesOf(routine, (date, rank, title, item) => {
        lines.set(date, [...(lines.get(date) ?? []), { rank, title, item }])
      })
      for (const [date, dayLines] of lines) {
        dayLines.sort(
          (one, other) =>
            one.rank - other.rank || one.title.localeCompare(other.title, viewer.i18n.locale)
        )
        days.set(date, [...(days.get(date) ?? []), ...dayLines.map(({ item }) => item)])
      }
    }
    return [...days.entries()]
      .sort(([one], [other]) => one.localeCompare(other))
      .map(([date, items]) => ({ date, offset: daysBetween(today, date), items }))
  }

  /**
   * The codes of the tracked measures without level yet, by local date
   * of their due date.
   */
  private upcomingMeasures(measures: ScheduledMeasure[], viewer: Viewer) {
    const byDay = new Map<string, string[]>()
    for (const { code, dueStatus, dueAt } of measures) {
      if (dueStatus === null && dueAt) {
        const date = dueAt.setZone(viewer.timezone).toISODate()!
        byDay.set(date, [...(byDay.get(date) ?? []), code])
      }
    }
    return byDay
  }

  private byName(routines: VivariumRoutine[]) {
    return [...routines].sort(
      (one, other) =>
        one.vivarium.name.localeCompare(other.vivarium.name) ||
        one.vivarium.id.localeCompare(other.vivarium.id)
    )
  }

  /**
   * The most recent first.
   */
  private compareCreation(one: PlannedView, other: PlannedView) {
    return (
      other.entry.createdAt.toMillis() - one.entry.createdAt.toMillis() ||
      other.entry.id.localeCompare(one.entry.id)
    )
  }

  /**
   * The most overdue first, then by title, then by vivarium.
   */
  private compareDue(
    one: { view: TaskView | PlannedView; vivarium: Vivarium },
    other: { view: TaskView | PlannedView; vivarium: Vivarium },
    viewer: Viewer
  ) {
    const overdue = (view: TaskView | PlannedView) =>
      view.mark!.status === 'overdue' ? view.mark!.days : 0
    return (
      overdue(other.view) - overdue(one.view) ||
      one.view.title.localeCompare(other.view.title, viewer.i18n.locale) ||
      one.vivarium.name.localeCompare(other.vivarium.name)
    )
  }
}
