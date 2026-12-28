import { errors as vineErrors } from '@vinejs/vine'
import app from '@adonisjs/core/services/app'
import { errors as authErrors } from '@adonisjs/auth'
import { errors as bouncerErrors } from '@adonisjs/bouncer'
import { errors as lucidErrors } from '@adonisjs/lucid'
import { errors as limiterErrors } from '@adonisjs/limiter'
import { errors as shieldErrors } from '@adonisjs/shield'
import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import InvalidImageException from '#exceptions/invalid_image_exception'
import FullLogEntryException from '#exceptions/full_log_entry_exception'
import LogEntryNotFoundException from '#exceptions/log_entry_not_found_exception'
import ArchivedVivariumException from '#exceptions/archived_vivarium_exception'
import type { StatusPageRange, StatusPageRenderer } from '@adonisjs/core/types/http'

export default class HttpExceptionHandler extends ExceptionHandler {
  /**
   * In debug mode, the exception handler will display verbose errors
   * with pretty printed stack traces.
   */
  protected debug = !app.inProduction

  /**
   * Status pages are used to display a custom HTML pages for certain error
   * codes. Rendered in production and in tests (so that they are tested);
   * development keeps the detailed error pages.
   */
  protected renderStatusPages = !app.inDev

  /**
   * Status pages is a collection of error code range and a callback
   * to return the HTML contents to send as a response.
   */
  protected statusPages: Record<StatusPageRange, StatusPageRenderer> = {
    '404': (_, { inertia }) => inertia.render('errors/not_found', {}),
    '500..599': (_, { inertia }) => inertia.render('errors/server_error', {}),
  }

  /**
   * The method is used for handling errors and returning
   * response to the client
   */
  async handle(error: unknown, ctx: HttpContext) {
    /**
     * Adding a photo (docs/features/22-gallery.md) always answers in JSON,
     * refusals included: the window sends the photos one by one without
     * leaving the page.
     */
    if (ctx.route?.pattern === '/vivariums/:id/photos' && ctx.request.method() === 'POST') {
      const { status, ...body } = this.photoRefusal(error, ctx)
      return ctx.response.status(status).json(body)
    }

    /**
     * An Inertia form would show the plain-text 429 response in a modal:
     * the limit is reported as a notification on the page instead.
     */
    if (error instanceof limiterErrors.E_TOO_MANY_REQUESTS && ctx.request.header('x-inertia')) {
      ctx.session.notify('error', error.getResponseMessage(ctx))
      return ctx.response.redirect().back()
    }

    /**
     * Failed login: one message whether the email exists or not, shown
     * like the other business errors.
     */
    if (error instanceof authErrors.E_INVALID_CREDENTIALS) {
      ctx.session.notify('error', error.getResponseMessage(error, ctx))
      return ctx.response.redirect().back()
    }

    /**
     * The routes of Transmit (docs/features/16-live-updates.md) are not
     * pages: without session, they answer 401, without redirection nor
     * intended URL, so that signing in never leads to the stream; with a
     * session but without valid CSRF token, 403, rather than a
     * redirection its client would take for a subscription. Their URLs
     * are those of the package, not declared in start/routes.ts.
     */
    if (ctx.route?.pattern.startsWith('/__transmit/')) {
      if (
        error instanceof authErrors.E_UNAUTHORIZED_ACCESS ||
        (error instanceof shieldErrors.E_BAD_CSRF_TOKEN && !ctx.auth.user)
      ) {
        return ctx.response.unauthorized()
      }
      if (error instanceof shieldErrors.E_BAD_CSRF_TOKEN) {
        return ctx.response.forbidden()
      }
    }

    /**
     * A guest is sent to the login page, which brings them back to the
     * page they asked for, query string included, once signed in
     * (docs/features/02-auth-profile.md). The auth package would also
     * forward that query string to the login page: it is left out.
     */
    if (
      error instanceof authErrors.E_UNAUTHORIZED_ACCESS &&
      error.guardDriverName === 'session' &&
      [null, 'html'].includes(ctx.request.accepts(['html', 'application/vnd.api+json', 'json']))
    ) {
      return ctx.response
        .redirect()
        .withIntendedUrl()
        .withQs(false)
        .toPath(error.redirectTo || '/')
    }

    /**
     * Refused access answers 403 with its page, form submissions included
     * (Bouncer would redirect them back): the administration is not shown
     * to non-administrators (docs/features/03-admin.md). A policy that
     * hides the existence of a resource (VivariumPolicy) denies with 404
     * instead, rendered as any missing page. A refusal that explains
     * itself (archived vivarium, action reserved to the owner of a shared
     * vivarium) is a notification on the previous page.
     */
    if (error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE) {
      if (error.response.status === 404) {
        return ctx.response.status(404).send(await ctx.inertia.render('errors/not_found', {}))
      }
      if (error.response.translation) {
        ctx.session.notify('error', error.getResponseMessage(ctx))
        return ctx.response.redirect().back()
      }
      return ctx.response.status(403).send(await ctx.inertia.render('errors/forbidden', {}))
    }

    return super.handle(error, ctx)
  }

  /**
   * The status and the message, in the language of the user, of a photo
   * that is not added. A missing CSRF token without session is an expired
   * session too. The parser refuses more than 16 MB (config/bodyparser.ts)
   * with the message of the validator for more than 15 MB. "errors": the
   * messages of the invalid fields.
   */
  private photoRefusal(
    error: unknown,
    { auth, i18n }: HttpContext
  ): { status: number; message: string; errors?: { field: string; message: string }[] } {
    if (error instanceof vineErrors.E_VALIDATION_ERROR) {
      const errors = (error.messages as { field: string; message: string }[]).map(
        ({ field, message }) => ({ field, message })
      )
      return { status: 422, message: errors[0].message, errors }
    }
    if (error instanceof InvalidImageException) {
      const message = i18n.t('errors.E_INVALID_IMAGE')
      return { status: 422, message, errors: [{ field: 'image', message }] }
    }
    if (error instanceof FullLogEntryException) {
      const message = i18n.t(`errors.${error.code}`)
      return { status: 422, message, errors: [{ field: 'logEntryId', message }] }
    }
    if (error instanceof LogEntryNotFoundException) {
      return { status: 404, message: i18n.t(`errors.${error.code}`) }
    }
    if ((error as { status?: unknown }).status === 413) {
      const size = '15mb'
      return { status: 413, message: i18n.t('validator.shared.messages.file.size', { size }) }
    }
    if (
      error instanceof authErrors.E_UNAUTHORIZED_ACCESS ||
      (error instanceof shieldErrors.E_BAD_CSRF_TOKEN && !auth.user)
    ) {
      return { status: 401, message: i18n.t('photos.upload_errors.signed_out') }
    }
    if (error instanceof shieldErrors.E_BAD_CSRF_TOKEN) {
      return { status: 403, message: i18n.t('photos.upload_errors.csrf') }
    }
    if (
      error instanceof lucidErrors.E_ROW_NOT_FOUND ||
      (error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE && error.response.status === 404)
    ) {
      return { status: 404, message: i18n.t('photos.upload_errors.vivarium_not_found') }
    }
    if (
      error instanceof ArchivedVivariumException ||
      error instanceof bouncerErrors.E_AUTHORIZATION_FAILURE
    ) {
      return { status: 403, message: i18n.t('errors.E_VIVARIUM_ARCHIVED') }
    }
    return { status: 500, message: i18n.t('photos.upload_errors.server') }
  }

  /**
   * The method is used to report error to the logging service or
   * the a third party error monitoring service.
   *
   * @note You should not attempt to send a response from this method.
   */
  async report(error: unknown, ctx: HttpContext) {
    return super.report(error, ctx)
  }
}
