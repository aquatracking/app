import { iso } from '#helpers/instants'
import type ConnectedApp from '#models/connected_app'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * A connected app as listed in the profile (docs/features/08-mcp.md).
 */
export default class ConnectedAppTransformer extends BaseTransformer<ConnectedApp> {
  toObject() {
    const { clientId, createdAt, lastUsedAt } = this.resource
    return {
      ...this.pick(this.resource, ['id', 'clientName', 'canWrite']),
      clientHost: new URL(clientId).host,
      createdAt: iso(createdAt),
      lastUsedAt: lastUsedAt && iso(lastUsedAt),
    }
  }
}
