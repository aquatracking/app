/**
 * Filter and page of the log in the query string
 * (docs/features/13-log.md). A missing or invalid page is the first one.
 * The redirections to the log carry only these, not the raw query string
 * ("withQs(false)"), which "forwardQueryString" (config/app.ts) would
 * forward as is.
 */
export function logQs(qs: Record<string, unknown>) {
  const page = Number.parseInt(String(qs.page ?? ''), 10)
  const category = typeof qs.category === 'string' && qs.category !== '' ? qs.category : null
  return {
    ...(category ? { category } : {}),
    ...(Number.isInteger(page) && page > 1 ? { page } : {}),
  }
}
