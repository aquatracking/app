import { test } from '@japa/runner'
import { DateTime, Settings } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'
import app from '@adonisjs/core/services/app'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import ConnectedApp, { type Scope } from '#models/connected_app'
import { OAuthService } from '#services/oauth_service'
import { UserFactory } from '#database/factories/user_factory'
import {
  CLIENT_ID,
  REDIRECT_URI,
  RESOURCE,
  connectApp,
  listTools,
  mcpRequest,
  pkce,
  expectStatus,
  bodyOf,
} from '#tests/helpers/assistants'

/**
 * A code of the user for the test client, as a consent creates it.
 */
async function issueCode(user: User, scopes: Scope[] = ['read', 'write']) {
  const { verifier, challenge } = pkce()
  const service = await app.container.make(OAuthService)
  const code = await service.createCode(
    user,
    {
      client: {
        clientId: CLIENT_ID,
        clientName: 'Test Assistant',
        host: 'assistant.example.com',
        redirectUri: REDIRECT_URI,
      },
      scopes,
      codeChallenge: challenge,
      state: null,
    },
    false
  )
  return { code, verifier }
}

function exchange(client: ApiClient, fields: Record<string, string>) {
  return client.post('/oauth/token').form({
    grant_type: 'authorization_code',
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    resource: RESOURCE,
    ...fields,
  })
}

function refresh(client: ApiClient, refreshToken: string) {
  return client.post('/oauth/token').form({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: CLIENT_ID,
    resource: RESOURCE,
  })
}

test.group('Assistants: tokens', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('MCP-8 a code exchanged with its verifier gives tokens and creates the connected app', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { code, verifier } = await issueCode(user, ['read'])

    const response = await exchange(client, { code, code_verifier: verifier })

    response.assertStatus(200)
    response.assertHeader('cache-control', 'no-store')
    const body = response.body()
    assert.equal(body.token_type, 'Bearer')
    assert.equal(body.expires_in, 3600)
    assert.equal(body.scope, 'read')
    assert.isString(body.refresh_token)
    const connectedApp = await ConnectedApp.findByOrFail('user_id', user.id)
    assert.deepEqual(connectedApp.scopes, ['read'])
    assert.equal(connectedApp.clientId, CLIENT_ID)

    const tokens = await ConnectedApp.accessTokens.all(connectedApp)
    assert.lengthOf(tokens, 1)
    assert.approximately(
      tokens[0].expiresAt!.getTime(),
      DateTime.now().plus({ hours: 1 }).toMillis(),
      60_000
    )
    assert.deepEqual(await listTools(client, body.access_token), [
      'get_photo',
      'get_series',
      'get_vivarium',
      'list_agenda',
      'list_inhabitants',
      'list_log_entries',
      'list_log_suggestions',
      'list_photos',
      'list_planned_entries',
      'list_readings',
      'list_recurring_tasks',
      'list_vivariums',
    ])
  })

  test('MCP-9 a code is refused with another verifier, client, redirect URI, once expired or used', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const assertInvalidGrant = (response: ApiResponse) => {
      response.assertStatus(400)
      assert.equal(response.body().error, 'invalid_grant')
    }

    const wrongVerifier = await issueCode(user)
    assertInvalidGrant(
      await exchange(client, { code: wrongVerifier.code, code_verifier: pkce().verifier })
    )

    const otherClient = await issueCode(user)
    assertInvalidGrant(
      await exchange(client, {
        code: otherClient.code,
        code_verifier: otherClient.verifier,
        client_id: 'https://other.example.com/client.json',
      })
    )

    const otherRedirect = await issueCode(user)
    assertInvalidGrant(
      await exchange(client, {
        code: otherRedirect.code,
        code_verifier: otherRedirect.verifier,
        redirect_uri: 'https://assistant.example.com/other',
      })
    )

    const expired = await issueCode(user)
    const later = DateTime.now().plus({ minutes: 5, seconds: 1 }).toMillis()
    Settings.now = () => later
    try {
      assertInvalidGrant(
        await exchange(client, { code: expired.code, code_verifier: expired.verifier })
      )
    } finally {
      Settings.now = () => Date.now()
    }

    /**
     * A code is used up by its first presentation: refused the second
     * time even after a success, and after a failure too.
     */
    const used = await issueCode(user)
    expectStatus(await exchange(client, { code: used.code, code_verifier: used.verifier }), 200)
    assertInvalidGrant(await exchange(client, { code: used.code, code_verifier: used.verifier }))
    assertInvalidGrant(
      await exchange(client, { code: wrongVerifier.code, code_verifier: wrongVerifier.verifier })
    )
    assert.lengthOf(await ConnectedApp.query().where('user_id', user.id), 1)
  })

  test('MCP-10 a refresh gives new tokens, and the previous refresh token is then refused', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { code, verifier } = await issueCode(user)
    const first = bodyOf(await exchange(client, { code, code_verifier: verifier }))

    const second = await refresh(client, first.refresh_token)

    second.assertStatus(200)
    assert.notEqual(second.body().access_token, first.access_token)
    assert.notEqual(second.body().refresh_token, first.refresh_token)
    assert.equal(second.body().scope, 'read write')
    const replay = await refresh(client, first.refresh_token)
    replay.assertStatus(400)
    assert.equal(replay.body().error, 'invalid_grant')
    expectStatus(await refresh(client, second.body().refresh_token), 200)
  })

  test('MCP-10 a refresh that fails to issue the access token leaves the refresh token usable', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { code, verifier } = await issueCode(user)
    const first = bodyOf(await exchange(client, { code, code_verifier: verifier }))

    const create = ConnectedApp.accessTokens.create
    ConnectedApp.accessTokens.create = async () => {
      throw new Error('access token refused by the test')
    }
    try {
      expectStatus(await refresh(client, first.refresh_token), 500)
    } finally {
      ConnectedApp.accessTokens.create = create
    }

    const retried = await refresh(client, first.refresh_token)
    retried.assertStatus(200)
    assert.notEqual(retried.body().refresh_token, first.refresh_token)
  })

  test('MCP-11 connecting the same client again replaces the connected app and its tokens', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const first = await issueCode(user, ['read', 'write'])
    const firstTokens = bodyOf(
      await exchange(client, { code: first.code, code_verifier: first.verifier })
    )

    const second = await issueCode(user, ['read'])
    const secondTokens = bodyOf(
      await exchange(client, { code: second.code, code_verifier: second.verifier })
    )

    const apps = await ConnectedApp.query().where('user_id', user.id)
    assert.lengthOf(apps, 1)
    assert.deepEqual(apps[0].scopes, ['read'])
    expectStatus(await mcpRequest(client, firstTokens.access_token, { method: 'tools/list' }), 401)
    expectStatus(await refresh(client, firstTokens.refresh_token), 400)
    expectStatus(await mcpRequest(client, secondTokens.access_token, { method: 'tools/list' }), 200)
  })

  test('MCP-12 an expired access token, an access token on the pages and a session on /mcp are refused', async ({
    client,
  }) => {
    const user = await UserFactory.create()
    const { connectedApp } = await connectApp(user)
    const expired = await ConnectedApp.accessTokens.create(connectedApp, ['read', 'write'])
    await db
      .from('auth_access_tokens')
      .where('id', String(expired.identifier))
      .update({ expires_at: DateTime.now().minus({ seconds: 1 }).toSQL() })

    expectStatus(await mcpRequest(client, expired.value!.release(), { method: 'tools/list' }), 401)

    const { token } = await connectApp(await UserFactory.create())
    const page = await client
      .get('/profile')
      .header('authorization', `Bearer ${token}`)
      .redirects(0)
    page.assertStatus(302)
    page.assertHeader('location', '/login')

    expectStatus(await mcpRequest(client, null, { method: 'tools/list' }).loginAs(user), 401)
  })

  test('MCP-13 a connected app unused for 90 days is no longer listed and its tokens are refused', async ({
    client,
    assert,
  }) => {
    /**
     * Three users, each with a connected app last used 91 days ago,
     * refused on refresh, on /mcp and left out of the profile.
     */
    const unused = async () => {
      const user = await UserFactory.create()
      const connection = await connectApp(user)
      connection.connectedApp.lastUsedAt = DateTime.now().minus({ days: 91 })
      await connection.connectedApp.save()
      return { user, ...connection }
    }

    const refreshed = await unused()
    expectStatus(await refresh(client, refreshed.refreshToken), 400)

    const called = await unused()
    expectStatus(await mcpRequest(client, called.token, { method: 'tools/list' }), 401)

    const listed = await unused()
    const profile = await client.get('/profile').withInertia().loginAs(listed.user)
    profile.assertInertiaPropsContains({ connectedApps: [] })

    /**
     * Never used: counted from its creation.
     */
    const neverUsed = await connectApp(await UserFactory.create())
    await db
      .from('connected_apps')
      .where('id', neverUsed.connectedApp.id)
      .update({ created_at: DateTime.now().minus({ days: 91 }).toSQL() })
    expectStatus(await mcpRequest(client, neverUsed.token, { method: 'tools/list' }), 401)

    for (const { connectedApp } of [refreshed, called, listed, neverUsed]) {
      assert.isNull(await ConnectedApp.find(connectedApp.id))
    }
  })

  test('MCP-28 beyond 20 token requests per minute and per IP, the endpoint answers 429', async ({
    client,
  }) => {
    for (let attempt = 0; attempt < 20; attempt++) {
      expectStatus(await refresh(client, 'unknown'), 400)
    }
    expectStatus(await refresh(client, 'unknown'), 429)
  })
})
