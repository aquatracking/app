/**
 * A recurring task or a planned entry a log entry completes.
 */
export interface Completion {
  kind: 'recurring' | 'planned'
  id: string
}

/**
 * What the preselection reads of a recurring task or of a planned entry
 * offered by the "Completes" field.
 */
export interface CompletionOption {
  id: string
  task: string | null
  productName: string | null
}

/**
 * The preselection of the "Completes" field of a new log entry, computed
 * by the page as the user types; kept here, out of the page, to be tested
 * (docs/features/15-routine.md, "Présélection"). The candidates are the
 * recurring tasks in progress of the category and its planned entries due
 * (today or overdue). For a maintenance or a product, the candidate whose
 * task or product is the one entered, case ignored; failing that, the only
 * candidate, when it has none. For the other categories, the only
 * candidate. Several, or none: null ("None").
 */
export function preselectCompletion(input: {
  category: string
  tasks: (CompletionOption & { ended: boolean })[]
  planned: (CompletionOption & { due: boolean })[]
  task: string
  productName: string
}): Completion | null {
  const candidates = [
    ...input.tasks
      .filter(({ ended }) => !ended)
      .map((option) => ({ kind: 'recurring' as const, option })),
    ...input.planned
      .filter(({ due }) => due)
      .map((option) => ({ kind: 'planned' as const, option })),
  ]
  const field =
    input.category === 'maintenance' ? 'task' : input.category === 'product' ? 'productName' : null
  let matching = candidates
  if (field) {
    const entered = input[field].trim().toLocaleLowerCase()
    const same = candidates.filter(
      ({ option }) => entered !== '' && option[field]?.toLocaleLowerCase() === entered
    )
    const onlyWithout = candidates.length === 1 && candidates[0].option[field] === null
    matching = same.length > 0 ? same : onlyWithout ? candidates : []
  }
  return matching.length === 1 ? { kind: matching[0].kind, id: matching[0].option.id } : null
}
