import { test } from '@japa/runner'
import encryption from '@adonisjs/core/services/encryption'
import type User from '#models/user'
import type { ApiClient } from '@japa/api-client'
import env from '#start/env'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import ConnectedApp from '#models/connected_app'
import OauthAuthorizationCode from '#models/oauth_authorization_code'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage, textOf } from '#tests/helpers/responses'
import {
  CLIENT_ID,
  REDIRECT_URI,
  authorizeQuery,
  clientDocument,
  mcpRequest,
  pkce,
  restoreClients,
  serveClients,
} from '#tests/helpers/assistants'

test.group('Assistants: discovery and authorization', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => serveClients({ [CLIENT_ID]: clientDocument() }))
  group.each.teardown(() => restoreClients())

  test('MCP-1 the MCP server without a token answers 401 and points to its metadata', async ({
    client,
    assert,
  }) => {
    const appUrl = env.get('APP_URL')
    /**
     * An installed instance: before its first account, every route leads
     * to the setup.
     */
    await UserFactory.create()

    const response = await mcpRequest(client, null, { method: 'tools/list' })

    response.assertStatus(401)
    response.assertHeader(
      'www-authenticate',
      `Bearer resource_metadata="${appUrl}/.well-known/oauth-protected-resource/mcp"`
    )

    for (const path of [
      '/.well-known/oauth-protected-resource/mcp',
      '/.well-known/oauth-protected-resource',
    ]) {
      const resource = await client.get(path)
      resource.assertStatus(200)
      assert.deepEqual(resource.body(), {
        resource: `${appUrl}/mcp`,
        authorization_servers: [appUrl],
        scopes_supported: ['read', 'write'],
        bearer_methods_supported: ['header'],
      })
    }

    const server = await client.get('/.well-known/oauth-authorization-server')
    server.assertStatus(200)
    assert.deepEqual(server.body(), {
      issuer: appUrl,
      authorization_endpoint: `${appUrl}/oauth/authorize`,
      token_endpoint: `${appUrl}/oauth/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
      scopes_supported: ['read', 'write'],
    })
  })

  test('MCP-2 a client that cannot be established is shown an error page, without redirection', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    serveClients({
      [CLIENT_ID]: clientDocument(),
      'https://wrong-id.example.com/client.json': clientDocument(),
      'https://no-redirect.example.com/client.json': clientDocument({
        client_id: 'https://no-redirect.example.com/client.json',
        redirect_uris: 'https://assistant.example.com/oauth/callback',
      }),
    })
    const { challenge } = pkce()

    const cases: Record<string, string>[] = [
      { client_id: 'http://assistant.example.com/client.json' },
      { client_id: 'https://assistant.example.com/' },
      { client_id: 'https://unknown.example.com/client.json' },
      { client_id: 'https://wrong-id.example.com/client.json' },
      { client_id: 'https://no-redirect.example.com/client.json' },
      { redirect_uri: 'https://attacker.example.com/callback' },
      { redirect_uri: 'http://assistant.example.com/oauth/callback' },
    ]
    for (const overrides of cases) {
      const response = await client
        .get('/oauth/authorize')
        .qs(authorizeQuery(challenge, overrides))
        .withInertia()
        .loginAs(user)
        .redirects(0)

      response.assertStatus(400)
      response.assertInertiaComponent('oauth/error')
    }
    assert.isNull(await OauthAuthorizationCode.findBy('user_id', user.id))
  })

  test('MCP-2 a loopback redirect URI is compared without its port, any other one exactly', async ({
    client,
  }) => {
    const user = await UserFactory.create()
    serveClients({
      [CLIENT_ID]: clientDocument({
        redirect_uris: [REDIRECT_URI, 'http://localhost/callback', 'http://127.0.0.1/callback'],
      }),
    })
    const { challenge } = pkce()
    const authorize = (redirectUri: string) =>
      client
        .get('/oauth/authorize')
        .qs(authorizeQuery(challenge, { redirect_uri: redirectUri }))
        .withInertia()
        .loginAs(user)
        .redirects(0)

    for (const accepted of ['http://localhost:51234/callback', 'http://127.0.0.1:8080/callback']) {
      const response = await authorize(accepted)
      response.assertStatus(200)
      response.assertInertiaComponent('oauth/authorize')
    }
    for (const refused of [
      'http://localhost:51234/other',
      'https://assistant.example.com:8443/oauth/callback',
    ]) {
      const response = await authorize(refused)
      response.assertStatus(400)
      response.assertInertiaPropsContains({ reason: 'invalid_redirect_uri' })
    }
  })

  test('MCP-4 a guest goes through the login, then sees the consent of the same request', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { challenge } = pkce()
    const query = authorizeQuery(challenge)

    const response = await client.get('/oauth/authorize').qs(query).redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/login')
    const login = await client
      .post('/login')
      .withSession(response.session())
      .withInertia()
      .form({ email: user.email, password: 'secret-password' })
      .withCsrfToken()
      .redirects(0)
    const intended = new URL(login.header('location')!, 'http://localhost')
    assert.equal(intended.pathname, '/oauth/authorize')
    assert.deepEqual(Object.fromEntries(intended.searchParams), query)

    const consent = await client
      .get(`${intended.pathname}${intended.search}`)
      .withInertia()
      .loginAs(user)
    consent.assertInertiaComponent('oauth/authorize')
    consent.assertInertiaPropsContains({
      client: {
        name: 'Test Assistant',
        host: 'assistant.example.com',
        redirectHost: 'assistant.example.com',
      },
      canWrite: true,
    })
  })

  test('MCP-5 the consent page shows the name, the host of the client and the rights asked', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { challenge } = pkce()

    const response = await client
      .get('/oauth/authorize')
      .qs(authorizeQuery(challenge))
      .loginAs(user)

    response.assertStatus(200)
    const page = textOf(renderedPage(response))
    assert.include(page, "Test Assistant demande l'accès à tous vos bacs, archivés compris.")
    assert.include(
      page,
      "Les données consultées par l'assistant sont transmises à l'éditeur de l'assistant (assistant.example.com)"
    )
    assert.include(page, 'Application identifiée par assistant.example.com')
    assert.include(page, 'Lecture et saisie')
    assert.include(page, 'Lecture seule')

    const readOnly = await client
      .get('/oauth/authorize')
      .qs(authorizeQuery(challenge, { scope: 'read' }))
      .withInertia()
      .loginAs(user)
    readOnly.assertInertiaPropsContains({ canWrite: false })
  })

  test('MCP-5 a client declaring another authentication method is treated as a public client', async ({
    client,
  }) => {
    const user = await UserFactory.create()
    serveClients({
      [CLIENT_ID]: clientDocument({
        token_endpoint_auth_method: 'private_key_jwt',
        token_endpoint_auth_methods_supported: ['none', 'private_key_jwt'],
      }),
    })
    const { challenge } = pkce()

    const response = await client
      .get('/oauth/authorize')
      .qs(authorizeQuery(challenge))
      .withInertia()
      .loginAs(user)

    response.assertStatus(200)
    response.assertInertiaComponent('oauth/authorize')
  })

  test('MCP-5 the user may grant only reading to a client asking for writing', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { challenge } = pkce()
    const pending = await pendingRequest(client, user, authorizeQuery(challenge))

    await client
      .post('/oauth/authorize')
      .withInertia()
      .form({ request: pending, decision: 'allow', access: 'read' })
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)

    const code = await OauthAuthorizationCode.findByOrFail('user_id', user.id)
    assert.deepEqual(code.scopes, ['read'])
  })

  test('MCP-6 "Allow" sends a code, the state and the issuer back to the client', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { challenge } = pkce()
    const pending = await pendingRequest(client, user, authorizeQuery(challenge))

    const response = await client
      .post('/oauth/authorize')
      .withInertia()
      .form({ request: pending, decision: 'allow', access: 'write' })
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)

    response.assertStatus(409)
    const location = new URL(response.header('x-inertia-location')!)
    assert.equal(`${location.origin}${location.pathname}`, REDIRECT_URI)
    assert.equal(location.searchParams.get('state'), 'state-123')
    assert.equal(location.searchParams.get('iss'), env.get('APP_URL'))
    const code = await OauthAuthorizationCode.findByOrFail('user_id', user.id)
    assert.deepEqual(code.scopes, ['read', 'write'])
    assert.equal(code.codeChallenge, challenge)
    assert.isString(location.searchParams.get('code'))
  })

  test('MCP-6 "Deny" sends access_denied back, without code nor connected app', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { challenge } = pkce()
    const pending = await pendingRequest(client, user, authorizeQuery(challenge))

    const response = await client
      .post('/oauth/authorize')
      .withInertia()
      .form({ request: pending, decision: 'deny', access: 'read' })
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)

    const location = new URL(response.header('x-inertia-location')!)
    assert.equal(location.searchParams.get('error'), 'access_denied')
    assert.equal(location.searchParams.get('state'), 'state-123')
    assert.equal(location.searchParams.get('iss'), env.get('APP_URL'))
    assert.isNull(location.searchParams.get('code'))
    assert.isNull(await OauthAuthorizationCode.findBy('user_id', user.id))
    assert.isNull(await ConnectedApp.findBy('user_id', user.id))
  })

  test('MCP-6 an answer without a valid pending request of the user is refused', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    const ofOther = await pendingRequest(client, other, authorizeQuery(pkce().challenge))

    for (const request of ['not-a-request', ofOther]) {
      const response = await client
        .post('/oauth/authorize')
        .withInertia()
        .form({ request, decision: 'allow', access: 'write' })
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)

      response.assertStatus(400)
      response.assertInertiaComponent('oauth/error')
      response.assertInertiaPropsContains({ reason: 'expired_request' })
    }
    assert.isNull(await OauthAuthorizationCode.findBy('user_id', user.id))
  })

  test('MCP-6 an expired pending request is refused', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const pending = await pendingRequest(client, user, authorizeQuery(pkce().challenge))
    /**
     * The same request, encrypted with a lifetime already over.
     */
    const purpose = 'oauth_authorization_request'
    const expired = encryption.encrypt(encryption.decrypt(pending, purpose), 1, purpose)
    await new Promise((resolve) => setTimeout(resolve, 10))

    const response = await client
      .post('/oauth/authorize')
      .withInertia()
      .form({ request: expired, decision: 'allow', access: 'write' })
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)

    response.assertInertiaPropsContains({ reason: 'expired_request' })
    assert.isNull(await OauthAuthorizationCode.findBy('user_id', user.id))
  })

  test('MCP-7 an invalid request is shown an error page of the instance, never sent back to the client', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { challenge } = pkce()

    const cases: [Record<string, string>, string][] = [
      [{ code_challenge: '' }, 'invalid_request'],
      [{ code_challenge_method: 'plain' }, 'invalid_request'],
      [{ state: 'x'.repeat(513) }, 'invalid_request'],
      [{ resource: '' }, 'invalid_target'],
      [{ resource: 'https://other.example.com/mcp' }, 'invalid_target'],
      [{ scope: 'admin' }, 'invalid_scope'],
      [{ response_type: 'token' }, 'unsupported_response_type'],
    ]
    for (const [overrides, reason] of cases) {
      const response = await client
        .get('/oauth/authorize')
        .qs(authorizeQuery(challenge, overrides))
        .withInertia()
        .loginAs(user)
        .redirects(0)

      response.assertStatus(400)
      response.assertInertiaComponent('oauth/error')
      response.assertInertiaPropsContains({ reason })
      assert.isUndefined(response.header('location'))
    }
    assert.isNull(await OauthAuthorizationCode.findBy('user_id', user.id))
  })

  test('MCP-6 two requests pending at once are both answered', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const first = await pendingRequest(
      client,
      user,
      authorizeQuery(pkce().challenge, { state: 'first' })
    )
    const second = await pendingRequest(
      client,
      user,
      authorizeQuery(pkce().challenge, { state: 'second' })
    )

    for (const [request, state] of [
      [first, 'first'],
      [second, 'second'],
    ]) {
      const answer = await client
        .post('/oauth/authorize')
        .withInertia()
        .form({ request, decision: 'allow', access: 'read' })
        .withCsrfToken()
        .loginAs(user)
        .redirects(0)

      answer.assertStatus(409)
      assert.equal(new URL(answer.header('x-inertia-location')!).searchParams.get('state'), state)
    }
  })

  test('MCP-28 beyond 20 authorization requests per minute and per IP, the endpoint answers 429', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { challenge } = pkce()

    for (let attempt = 0; attempt < 20; attempt++) {
      const response = await client
        .get('/oauth/authorize')
        .qs(authorizeQuery(challenge))
        .withInertia()
        .loginAs(user)
      response.assertStatus(200)
    }
    const limited = await client.get('/oauth/authorize').qs(authorizeQuery(challenge)).loginAs(user)
    limited.assertStatus(429)
    assert.exists(limited.header('retry-after'))
  })
})

/**
 * Shows the consent page of a request and returns the pending request
 * it put in the session.
 */
async function pendingRequest(client: ApiClient, user: User, query: Record<string, string>) {
  const response = await client.get('/oauth/authorize').qs(query).withInertia().loginAs(user)
  response.assertStatus(200)
  return response.inertiaProps.request as string
}
