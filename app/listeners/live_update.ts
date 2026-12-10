import type Vivarium from '#models/vivarium'
import db from '@adonisjs/lucid/services/db'
import transmit from '@adonisjs/transmit/services/main'

/**
 * Subject of a change of a vivarium (docs/features/16-live-updates.md).
 */
type LiveUpdateTopic = 'measures' | 'log' | 'routine'

/**
 * Translates the business events into signals (ADR 0014): on the channel
 * "users/<id>" of the owner and of each member of the vivarium at the
 * time of the event, read in one query, "{ vivariumId, topic }" and
 * nothing else. The pages that receive it reload their props.
 */
export default class LiveUpdate {
  async measures({ vivarium }: { vivarium: Vivarium }) {
    await this.signal(vivarium, 'measures')
  }

  async log({ vivarium }: { vivarium: Vivarium }) {
    await this.signal(vivarium, 'log')
  }

  async routine({ vivarium }: { vivarium: Vivarium }) {
    await this.signal(vivarium, 'routine')
  }

  private async signal(vivarium: Vivarium, topic: LiveUpdateTopic) {
    const viewers: { user_id: string }[] = await db
      .from('vivariums')
      .where('id', vivarium.id)
      .select('user_id')
      .union((members) =>
        members.from('vivarium_members').where('vivarium_id', vivarium.id).select('user_id')
      )
    for (const { user_id: userId } of viewers) {
      transmit.broadcast(`users/${userId}`, { vivariumId: vivarium.id, topic })
    }
  }
}
