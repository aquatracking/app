/*
|--------------------------------------------------------------------------
| Live updates
|--------------------------------------------------------------------------
|
| The routes of Transmit (docs/features/16-live-updates.md), behind a
| session: a signed-in user subscribes to their own channel only,
| "users/<id>". Any other channel is refused.
|
*/

import { middleware } from '#start/kernel'
import transmit from '@adonisjs/transmit/services/main'

transmit.registerRoutes((route) => route.use(middleware.auth()))

transmit.authorize<{ id: string }>('users/:id', (ctx, { id }) => ctx.auth.user?.id === id)
/**
 * Transmit accepts a channel without rule: every other channel is
 * refused (400), "vivariums/<id>" included.
 */
transmit.authorize('*', () => false)
