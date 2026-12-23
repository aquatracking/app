/**
 * Page of a list in the query string, a missing or invalid one being the
 * first. The redirections to the list carry only it, not the raw query
 * string ("withQs(false)"), which "forwardQueryString" (config/app.ts)
 * would forward as is.
 */
export function pageQs(qs: Record<string, unknown>) {
  const page = Number.parseInt(String(qs.page ?? ''), 10)
  return Number.isInteger(page) && page > 1 ? { page } : {}
}
