/*
|--------------------------------------------------------------------------
| Rate limiters
|--------------------------------------------------------------------------
|
| Each limiter is a middleware applied to its routes in start/routes.ts.
| Without "usingKey", the key is the name of the limiter and the IP of
| the client.
|
*/

import limiter from '@adonisjs/limiter/services/main'

/**
 * Submissions of the setup form: 10 per minute and per IP.
 */
export const setupThrottle = limiter.define('setup', () => {
  return limiter.allowRequests(10).every('1 minute')
})

/**
 * Requests of a password reset link: 3 per hour and per IP. Login
 * attempts are limited by the login service, which counts failures only.
 */
export const forgotPasswordThrottle = limiter.define('forgot_password', () => {
  return limiter.allowRequests(3).every('1 hour')
})

/**
 * Authorization requests of the assistants, which fetch the document of
 * the client, and token requests: 20 per minute and per IP each
 * (docs/features/08-mcp.md). The calls of /mcp are limited per connected
 * app by McpAuthMiddleware.
 */
export const oauthAuthorizeThrottle = limiter.define('oauth_authorize', () => {
  return limiter.allowRequests(20).every('1 minute')
})

/**
 * Calls of /mcp per IP, before their token is checked: 120 per minute.
 * Checking a token writes its last use, even when its secret is wrong.
 */
export const mcpThrottle = limiter.define('mcp', () => {
  return limiter.allowRequests(120).every('1 minute')
})

export const oauthTokenThrottle = limiter.define('oauth_token', () => {
  return limiter.allowRequests(20).every('1 minute')
})
