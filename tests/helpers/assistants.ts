import env from '#start/env'
import { createHash } from 'node:crypto'
import type User from '#models/user'
import app from '@adonisjs/core/services/app'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import string from '@adonisjs/core/helpers/string'
import ConnectedApp, { type Scope } from '#models/connected_app'
import { hashToken } from '#models/mixins/with_one_time_token'
import { ClientMetadataService } from '#services/client_metadata_service'
import InvalidOauthClientException from '#exceptions/invalid_oauth_client_exception'

/**
 * Assistants in the tests (docs/features/08-mcp.md): clients whose
 * metadata documents are served without network, connected apps with
 * their tokens, and calls of the MCP server.
 */

export const CLIENT_ID = 'https://assistant.example.com/oauth/client.json'
export const REDIRECT_URI = 'https://assistant.example.com/oauth/callback'
export const RESOURCE = `${env.get('APP_URL')}/mcp`

/**
 * ClientMetadataService reading its documents from a map instead of the
 * network: an unknown URL is unreachable.
 */
class FakeClientMetadataService extends ClientMetadataService {
  constructor(protected documents: Record<string, unknown>) {
    super()
  }

  protected async fetchDocument(clientId: string) {
    const document = this.documents[clientId]
    if (document === undefined) {
      throw new InvalidOauthClientException('unreachable_client_document')
    }
    return document as Record<string, unknown>
  }
}

/**
 * Serves the given metadata documents, by URL, until the end of the test
 * group ("restoreClients").
 */
export function serveClients(documents: Record<string, unknown>) {
  app.container.swap(ClientMetadataService, () => new FakeClientMetadataService(documents))
}

export function restoreClients() {
  app.container.restore(ClientMetadataService)
}

/**
 * The metadata document of the test client.
 */
export function clientDocument(overrides: Record<string, unknown> = {}) {
  return {
    client_id: CLIENT_ID,
    client_name: 'Test Assistant',
    redirect_uris: [REDIRECT_URI],
    token_endpoint_auth_method: 'none',
    ...overrides,
  }
}

/**
 * A PKCE verifier and its S256 challenge.
 */
export function pkce() {
  const verifier = string.random(64).replace(/[^A-Za-z0-9]/g, 'a')
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') }
}

/**
 * Query string of an authorization request of the test client.
 */
export function authorizeQuery(challenge: string, overrides: Record<string, string> = {}) {
  return {
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: RESOURCE,
    scope: 'read write',
    state: 'state-123',
    ...overrides,
  }
}

/**
 * A connected app of the user for the test client, with an access token
 * and a refresh token, created directly.
 */
export async function connectApp(user: User, scopes: Scope[] = ['read', 'write']) {
  const refreshToken = string.random(48)
  const connectedApp = await ConnectedApp.create({
    userId: user.id,
    clientId: CLIENT_ID,
    clientName: 'Test Assistant',
    scopes,
    refreshTokenHash: hashToken(refreshToken),
  })
  const accessToken = await ConnectedApp.accessTokens.create(connectedApp, scopes)
  return { connectedApp, token: accessToken.value!.release(), refreshToken }
}

/**
 * MCP protocol revision of the requests of the tests.
 */
export const PROTOCOL_VERSION = '2026-07-28'

/**
 * A JSON-RPC request to the MCP server, in the stateless form of the
 * 2026-07-28 revision: protocol version, client info and capabilities in
 * "_meta" and in headers.
 */
export function mcpRequest(
  client: ApiClient,
  token: string | null,
  body: { method: string; params?: Record<string, unknown> }
) {
  const params = body.params ?? {}
  const request = client
    .post('/mcp')
    .header('accept', 'application/json, text/event-stream')
    .header('mcp-protocol-version', PROTOCOL_VERSION)
    .header('mcp-method', body.method)
    .json({
      jsonrpc: '2.0',
      id: 1,
      method: body.method,
      params: {
        ...params,
        _meta: {
          'io.modelcontextprotocol/protocolVersion': PROTOCOL_VERSION,
          'io.modelcontextprotocol/clientInfo': { name: 'tests', version: '1.0.0' },
          'io.modelcontextprotocol/clientCapabilities': {},
        },
      },
    })
  if (typeof params.name === 'string') {
    request.header('mcp-name', params.name)
  }
  return token ? request.header('authorization', `Bearer ${token}`) : request
}

/**
 * Calls a tool: its result, with the parsed JSON of its text when it is
 * not an error.
 */
export async function callTool(
  client: ApiClient,
  token: string,
  name: string,
  args: Record<string, unknown> = {}
) {
  const response = await mcpRequest(client, token, {
    method: 'tools/call',
    params: { name, arguments: args },
  })
  const result = response.body().result as
    { isError?: boolean; content: { type: string; text: string }[] } | undefined
  const text = result?.content?.[0]?.text ?? ''
  return {
    response,
    result,
    isError: result?.isError === true,
    text,
    data: result && !result.isError ? JSON.parse(text) : null,
  }
}

/**
 * Names of the tools the MCP server lists.
 */
export async function listTools(client: ApiClient, token: string) {
  const response = await mcpRequest(client, token, { method: 'tools/list', params: {} })
  return ((response.body().result?.tools ?? []) as { name: string }[])
    .map(({ name }) => name)
    .sort()
}

/**
 * Asserts the status of a response, awaited in the argument.
 */
export function expectStatus(response: ApiResponse, status: number) {
  response.assertStatus(status)
}

/**
 * The body of a response, awaited in the argument.
 */
export function bodyOf(response: ApiResponse) {
  return response.body()
}
