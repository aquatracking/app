/**
 * Filters and page of the history in the query string. A missing or
 * invalid page is the first one. The redirections to the history carry
 * only these, not the raw query string ("withQs(false)"), which
 * "forwardQueryString" (config/app.ts) would forward as is.
 */
export function historyQs(qs: Record<string, unknown>) {
  const page = Number.parseInt(String(qs.page ?? ''), 10)
  const type = typeof qs.type === 'string' && qs.type !== '' ? qs.type : null
  const source =
    typeof qs.source === 'string' && qs.source !== '' && qs.source !== 'manual' ? qs.source : null
  return {
    ...(source ? { source } : {}),
    ...(type ? { type } : {}),
    ...(Number.isInteger(page) && page > 1 ? { page } : {}),
  }
}
