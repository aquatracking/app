import type User from '#models/user'
import type Vivarium from '#models/vivarium'
import type { HttpContext } from '@adonisjs/core/http'
import type { LogEntryService } from '#services/log_entry_service'
import { DOSE_UNITS, logCategoriesFor } from '#catalog/log_categories'
import LogCategoryTransformer from '#transformers/log_category_transformer'
import LogProductSuggestionTransformer from '#transformers/log_product_suggestion_transformer'

/**
 * Props of the form of a log entry, on the pages that open it: the log,
 * the dashboard and the charts (docs/features/13-log.md). The categories
 * that apply to the vivarium and the units of a dose; the suggestions of
 * products and of tasks are absent from the first render, each loaded by
 * a partial reload once its category is chosen.
 */
export function logFormProps(
  inertia: HttpContext['inertia'],
  service: LogEntryService,
  user: User,
  vivarium: Vivarium
) {
  return {
    logCategories: LogCategoryTransformer.transform(logCategoriesFor(vivarium.kind)),
    doseUnits: [...DOSE_UNITS],
    productSuggestions: inertia.optional(async () =>
      LogProductSuggestionTransformer.transform(await service.productSuggestions(user, vivarium))
    ),
    taskSuggestions: inertia.optional(() => service.taskSuggestions(user)),
  }
}
