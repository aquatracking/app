import vine from '@vinejs/vine'

/**
 * The answer of the consent page (docs/features/08-mcp.md): the pending
 * request it answers, encrypted, the decision, and the rights granted, reading only
 * or those requested.
 */
export const consentValidator = vine.create({
  request: vine.string(),
  decision: vine.enum(['allow', 'deny']),
  access: vine.enum(['read', 'write']),
})
