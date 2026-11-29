import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import ConnectedApp from '#models/connected_app'
import OauthAuthorizationCode from '#models/oauth_authorization_code'
import { PasswordResetService } from '#services/password_reset_service'
import { UserFactory } from '#database/factories/user_factory'
import { renderedPage, textOf } from '#tests/helpers/responses'
import { connectApp, expectStatus, mcpRequest } from '#tests/helpers/assistants'

test.group('Assistants: connected apps', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())

  test('MCP-22 a password reset revokes the connected apps, a password change does not', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const reset = await connectApp(user)
    await OauthAuthorizationCode.create({
      userId: user.id,
      tokenHash: 'pending-code-hash',
      clientId: reset.connectedApp.clientId,
      clientName: 'Test Assistant',
      redirectUri: 'https://assistant.example.com/oauth/callback',
      codeChallenge: 'challenge',
      scopes: ['read', 'write'],
      expiresAt: DateTime.now().plus({ minutes: 5 }),
    })
    const passwordResetService = await app.container.make(PasswordResetService)
    const token = await passwordResetService.createToken(user)

    await client
      .post(`/reset-password/${token}`)
      .withInertia()
      .header('referer', `/reset-password/${token}`)
      .form({ password: 'new-secret-password', passwordConfirmation: 'new-secret-password' })
      .withCsrfToken()
      .redirects(0)

    assert.isNull(await ConnectedApp.find(reset.connectedApp.id))
    assert.isNull(await OauthAuthorizationCode.findBy('user_id', user.id))
    expectStatus(await mcpRequest(client, reset.token, { method: 'tools/list' }), 401)

    const changed = await connectApp(user)
    await client
      .put('/profile/password')
      .withInertia()
      .loginAs(user)
      .form({
        currentPassword: 'new-secret-password',
        password: 'other-secret-password',
        passwordConfirmation: 'other-secret-password',
      })
      .withCsrfToken()
      .redirects(0)

    assert.isNotNull(await ConnectedApp.find(changed.connectedApp.id))
    expectStatus(await mcpRequest(client, changed.token, { method: 'tools/list' }), 200)
  })

  test('MCP-23 the profile shows the URL of the MCP server and the connected apps of the user only', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const { connectedApp } = await connectApp(user, ['read'])
    await connectedApp.recordUse()
    await connectApp(await UserFactory.create())

    const response = await client.get('/profile').loginAs(user)

    response.assertStatus(200)
    const page = renderedPage(response)
    const text = textOf(page)
    assert.include(text, 'Applications connectées')
    assert.include(text, 'Test Assistant')
    assert.include(text, 'assistant.example.com')
    assert.include(text, 'Lecture seule')
    assert.include(text, 'Dernière utilisation')
    assert.equal(text.split('Test Assistant').length - 1, 1)

    const props = await client.get('/profile').withInertia().loginAs(user)
    const { mcpUrl, connectedApps } = props.inertiaProps as {
      mcpUrl: string
      connectedApps: { id: string; canWrite: boolean }[]
    }
    assert.equal(mcpUrl, `${env.get('APP_URL')}/mcp`)
    assert.include(page, mcpUrl)
    assert.deepEqual(
      connectedApps.map(({ id, canWrite }) => ({ id, canWrite })),
      [{ id: connectedApp.id, canWrite: false }]
    )
  })

  test('MCP-24 revoking a connected app deletes it with its tokens, not the one of another user', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { connectedApp, token, refreshToken } = await connectApp(user)
    const other = await connectApp(await UserFactory.create())

    const refused = await client
      .delete(`/profile/connected-apps/${other.connectedApp.id}`)
      .withInertia()
      .header('referer', '/profile')
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)
    refused.assertStatus(404)
    assert.isNotNull(await ConnectedApp.find(other.connectedApp.id))

    const response = await client
      .delete(`/profile/connected-apps/${connectedApp.id}`)
      .withInertia()
      .header('referer', '/profile')
      .withCsrfToken()
      .loginAs(user)
      .redirects(0)

    response.assertHeader('location', '/profile')
    assert.isNull(await ConnectedApp.find(connectedApp.id))
    expectStatus(await mcpRequest(client, token, { method: 'tools/list' }), 401)
    const refresh = await client.post('/oauth/token').form({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: connectedApp.clientId,
      resource: `${env.get('APP_URL')}/mcp`,
    })
    refresh.assertStatus(400)
  })

  test('MCP-25 deleting a user from the administration deletes their connected apps, codes and tokens', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.merge({ isAdmin: true }).create()
    const user = await UserFactory.create()
    const { connectedApp } = await connectApp(user)
    await OauthAuthorizationCode.create({
      userId: user.id,
      tokenHash: 'hash',
      clientId: connectedApp.clientId,
      clientName: 'Test Assistant',
      redirectUri: 'https://assistant.example.com/oauth/callback',
      codeChallenge: 'challenge',
      scopes: ['read'],
      expiresAt: DateTime.now().plus({ minutes: 5 }),
    })

    await client
      .delete(`/admin/users/${user.id}`)
      .withInertia()
      .header('referer', '/admin/users')
      .form({ email: user.email })
      .withCsrfToken()
      .loginAs(admin)
      .redirects(0)

    assert.isNull(await ConnectedApp.find(connectedApp.id))
    assert.isNull(await OauthAuthorizationCode.findBy('user_id', user.id))
    const tokens = await db.from('auth_access_tokens').where('tokenable_id', connectedApp.id)
    assert.lengthOf(tokens, 0)
  })

  test('MCP-26 the last use of a connected app is recorded by a call of /mcp, at most once per hour', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { connectedApp, token } = await connectApp(user)
    assert.notExists(connectedApp.lastUsedAt)

    expectStatus(await mcpRequest(client, token, { method: 'tools/list' }), 200)
    await connectedApp.refresh()
    const first = connectedApp.lastUsedAt!
    assert.isNotNull(first)

    expectStatus(await mcpRequest(client, token, { method: 'tools/list' }), 200)
    await connectedApp.refresh()
    assert.equal(connectedApp.lastUsedAt!.toMillis(), first.toMillis())

    connectedApp.lastUsedAt = DateTime.now().minus({ hours: 2 })
    await connectedApp.save()
    expectStatus(await mcpRequest(client, token, { method: 'tools/list' }), 200)
    await connectedApp.refresh()
    assert.isTrue(connectedApp.lastUsedAt! > DateTime.now().minus({ minutes: 1 }))
  })

  test('MCP-27 a request of /mcp from a foreign origin is refused, GET answers 405', async ({
    client,
  }) => {
    const user = await UserFactory.create()
    const { token } = await connectApp(user)

    expectStatus(
      await mcpRequest(client, token, { method: 'tools/list' }).header(
        'origin',
        'https://attacker.example.com'
      ),
      403
    )
    expectStatus(
      await mcpRequest(client, token, { method: 'tools/list' }).header(
        'origin',
        new URL(env.get('APP_URL')).origin
      ),
      200
    )
    expectStatus(await client.get('/mcp'), 405)
    expectStatus(await client.delete('/mcp'), 405)
  })

  test('MCP-28 beyond 60 calls per minute, /mcp answers 429 for this connected app only', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { token } = await connectApp(user)
    const other = await connectApp(await UserFactory.create())

    for (let call = 0; call < 60; call++) {
      expectStatus(await mcpRequest(client, token, { method: 'tools/list' }), 200)
    }
    const limited = await mcpRequest(client, token, { method: 'tools/list' })
    limited.assertStatus(429)
    assert.exists(limited.header('retry-after'))
    expectStatus(await mcpRequest(client, other.token, { method: 'tools/list' }), 200)
  })

  test('MCP-28 beyond 30 failed authentications per minute and per IP, /mcp answers 429 before checking the token', async ({
    assert,
    client,
  }) => {
    /**
     * Authenticated calls do not count per IP: three connected apps,
     * 150 calls from the same address, each app under its own 60.
     */
    for (let index = 0; index < 3; index++) {
      const { token } = await connectApp(await UserFactory.create())
      for (let call = 0; call < 50; call++) {
        expectStatus(await mcpRequest(client, token, { method: 'tools/list' }), 200)
      }
    }

    for (let call = 0; call < 30; call++) {
      expectStatus(await mcpRequest(client, 'mat_1.wrong', { method: 'tools/list' }), 401)
    }
    const limited = await mcpRequest(client, 'mat_1.wrong', { method: 'tools/list' })
    limited.assertStatus(429)
    assert.exists(limited.header('retry-after'))
  })

  test('MCP-27 the MCP server answers in JSON, and still serves a request of the previous revision', async ({
    assert,
    client,
  }) => {
    const user = await UserFactory.create()
    const { token } = await connectApp(user)

    const modern = await mcpRequest(client, token, {
      method: 'tools/call',
      params: { name: 'list_vivariums', arguments: {} },
    })
    modern.assertStatus(200)
    assert.match(modern.header('content-type')!, /^application\/json/)

    const legacy = await client
      .post('/mcp')
      .header('authorization', `Bearer ${token}`)
      .header('accept', 'application/json, text/event-stream')
      .json({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: { name: 'list_vivariums', arguments: {} },
      })
    legacy.assertStatus(200)
    const message = JSON.parse(legacy.text().split('data: ')[1])
    assert.equal(message.id, 7)
    assert.deepEqual(JSON.parse(message.result.content[0].text).vivariums, [])
  })
})
