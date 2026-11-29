import type { HttpContext } from '@adonisjs/core/http'
import { createMcpServer } from '#mcp/server'
import type ConnectedApp from '#models/connected_app'
import { createMcpHandler } from '@modelcontextprotocol/server'

/**
 * The MCP handler of the instance, shared by the requests: it builds the
 * server of each request for its connected app, passed in "authInfo".
 * Answers in JSON, never in an open stream: without sessions nor
 * subscriptions, a response ends with its result (a request of the
 * previous protocol revision is still answered by a one-message SSE
 * stream, by the stateless fallback of the SDK).
 */
const handler = createMcpHandler(
  ({ authInfo }) => createMcpServer(authInfo!.extra!.connectedApp as ConnectedApp),
  { legacy: 'stateless', responseMode: 'json', maxSubscriptions: 0 }
)

/**
 * The MCP server of the instance (docs/features/08-mcp.md): stateless
 * Streamable HTTP, one POST per message. The request is authenticated by
 * McpAuthMiddleware, which sets its connected app.
 */
export default class McpController {
  async handle({ request, response, connectedApp }: HttpContext) {
    if (!connectedApp) {
      throw new Error('McpController needs McpAuthMiddleware')
    }
    /**
     * The raw body: the body parser trims strings and turns empty ones
     * into null, which would change the arguments of the tools.
     */
    const answer = await handler.fetch(
      new Request(request.completeUrl(), {
        method: 'POST',
        headers: this.forwardedHeaders(request.headers()),
        body: request.raw() ?? '',
      }),
      {
        authInfo: {
          token: connectedApp.id,
          clientId: connectedApp.clientId,
          scopes: connectedApp.scopes,
          extra: { connectedApp },
        },
      }
    )
    response.status(answer.status)
    answer.headers.forEach((value, key) => response.header(key, value))
    return response.send(await answer.text())
  }

  /**
   * Headers the MCP handler reads: content negotiation and the MCP ones
   * ("mcp-protocol-version", "mcp-method"…). Neither the token nor the
   * cookies.
   */
  private forwardedHeaders(headers: Record<string, string | string[] | undefined>) {
    const forwarded: Record<string, string> = {}
    for (const [name, value] of Object.entries(headers)) {
      if (
        value !== undefined &&
        (name === 'content-type' || name === 'accept' || name.startsWith('mcp-'))
      ) {
        forwarded[name] = Array.isArray(value) ? value.join(', ') : value
      }
    }
    return forwarded
  }

  /**
   * GET and DELETE: no stream nor session in a stateless server.
   */
  async methodNotAllowed({ response }: HttpContext) {
    return response.status(405).header('Allow', 'POST').json({ error: 'Method not allowed' })
  }
}
