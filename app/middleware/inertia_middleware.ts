import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type User from '#models/user'
import Vivarium from '#models/vivarium'
import UserTransformer from '#transformers/user_transformer'
import VivariumTransformer from '#transformers/vivarium_transformer'
import { AgendaService } from '#services/agenda_service'
import BaseInertiaMiddleware from '@adonisjs/inertia/inertia_middleware'

/**
 * Success or business error message shown once after a redirect.
 */
export type Notification = { type: 'success' | 'error'; message: string }

/**
 * Invitation or password reset link just created by an administrator,
 * shown once in a window to copy it (docs/features/03-admin.md). The
 * token is stored hashed: this is the only moment the link is known.
 */
export type GeneratedLink = {
  kind: 'invitation' | 'password_reset'
  email: string
  url: string
  emailed: boolean
}

/**
 * Token of a sensor just created, re-enabled or regenerated, shown once
 * in a window with the Home Assistant guide (docs/features/12-sensors.md).
 * Only its hash is stored: this is the only moment the token is known.
 */
export type DeviceToken = { deviceId: string; deviceName: string; token: string }

/**
 * Cookie written by the browser when the sidebar is expanded or collapsed
 * (inertia/components/ui/sidebar/utils.ts), read so that the server
 * renders it in the same state.
 */
const SIDEBAR_COOKIE = 'sidebar_state'

export default class InertiaMiddleware extends BaseInertiaMiddleware {
  async share(ctx: HttpContext) {
    /**
     * The share method is called everytime an Inertia page is rendered.
     * Session, auth and i18n are server middleware (start/kernel.ts), so
     * they are set even on 404 pages. They are still missing when an error
     * is raised before them: never assume the HttpContext is fully hydrated.
     */
    const { auth, i18n } = ctx as Partial<HttpContext>
    const vivariums = auth?.user ? await this.vivariumsInService(auth.user) : []

    /**
     * Data shared with all Inertia pages. Make sure you are using
     * transformers for rich data-types like Models.
     */
    return {
      errors: ctx.inertia.always(this.getValidationErrors(ctx)),
      user: ctx.inertia.always(auth?.user ? UserTransformer.transform(auth.user) : undefined),
      locale: ctx.inertia.always(i18n?.locale ?? 'en'),
      timezone: ctx.inertia.always(auth?.user?.timezone ?? 'UTC'),
      mailEnabled: ctx.inertia.always(app.config.get<boolean>('app.mail.enabled')),
      /**
       * Instant of the response, in UTC: the pages compute relative times
       * and today's date from it until mounted, so the server rendering
       * and the hydration in the browser give the same text
       * (inertia/composables/use_now.ts).
       */
      now: ctx.inertia.always(DateTime.utc().toISO()),
      /**
       * The sidebar of the pages of a signed-in user (docs/ui.md): the
       * vivariums in service they own or are a member of, by name, and
       * whether it is expanded, collapsed only when the browser said so.
       */
      navigationVivariums: ctx.inertia.always(
        auth?.user
          ? VivariumTransformer.transform(vivariums, auth.user).useVariant('forNavigation')
          : undefined
      ),
      /**
       * The number next to "To do" on the pages of a vivarium, next to
       * "Agenda" on the others (docs/features/19-interface-redesign.md,
       * "Nombre dû"). Lazy: computed at each visit, and by a partial
       * reload only when it asks for it, as a live update does.
       */
      dueCount: () => this.dueCount(ctx, vivariums),
      sidebarOpen: ctx.inertia.always(
        ctx.request.plainCookie(SIDEBAR_COOKIE, { encoded: false }) !== 'false'
      ),
    }
  }

  private vivariumsInService(user: User) {
    return Vivarium.query()
      .withScopes((scopes) => scopes.accessibleBy(user))
      .withScopes((scopes) => scopes.active())
      .preload('cover')
      .orderBy('name', 'asc')
  }

  /**
   * What is due on the vivarium of the page, or on all those in service
   * the user sees. Null on an archived vivarium, or one they do not see,
   * and without a signed-in user.
   */
  private async dueCount(ctx: HttpContext, inService: Vivarium[]) {
    const { auth, i18n, route, params } = ctx as Partial<HttpContext>
    if (!auth?.user || !i18n) {
      return null
    }
    const onVivarium = route?.pattern.startsWith('/vivariums/:id') ?? false
    const vivariums = onVivarium ? inService.filter(({ id }) => id === params?.id) : inService
    if (onVivarium && vivariums.length === 0) {
      return null
    }
    const agendaService = await ctx.containerResolver.make(AgendaService)
    return agendaService.dueCount(vivariums, {
      timezone: auth.user.timezone,
      now: DateTime.now(),
      i18n,
    })
  }

  flash(ctx: HttpContext) {
    /**
     * Flash messages travel in the dedicated `flash` field of the page
     * object instead of props, and the client strips them from history
     * state so they never reappear when navigating back.
     */
    const { session } = ctx as Partial<HttpContext>
    const notification: Notification | undefined = session?.flashMessages.get('notification')
    const generatedLink: GeneratedLink | undefined = session?.flashMessages.get('generatedLink')
    const deviceToken: DeviceToken | undefined = session?.flashMessages.get('deviceToken')

    /**
     * The entry of the log just saved: its photos are sent only then
     * (docs/features/23-log-photos.md). A refused one has none, even when
     * it is redirected as a saved one, with a notification.
     */
    const logEntryId: string | undefined = session?.flashMessages.get('logEntryId')

    return { notification, generatedLink, deviceToken, logEntryId }
  }

  async handle(ctx: HttpContext, next: NextFn) {
    await this.init(ctx)

    const output = await next()
    this.dispose(ctx)

    return output
  }
}

declare module '@adonisjs/inertia/types' {
  type MiddlewareSharedProps = InferSharedProps<InertiaMiddleware>
  export interface SharedProps extends MiddlewareSharedProps {}
}
