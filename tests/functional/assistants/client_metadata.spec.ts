import http from 'node:http'
import { test } from '@japa/runner'
import type { AddressInfo } from 'node:net'
import { ClientMetadataService, isPublicAddress } from '#services/client_metadata_service'

/**
 * The real reading of the metadata documents of the clients
 * (docs/features/08-mcp.md): the other tests serve them without network.
 */

/**
 * The service reading over HTTP from a server of the test, on the
 * loopback that the real service refuses. Everything else is the real
 * reading: status, type, size, redirections, checks of the document.
 */
class LoopbackClientMetadataService extends ClientMetadataService {
  protected isAcceptedClientId(value: string) {
    return value.startsWith('http://127.0.0.1:')
  }

  protected isAllowedAddress(address: string) {
    return address === '127.0.0.1'
  }

  protected transport() {
    return http
  }
}

/**
 * A server answering each path with the given handler, on a free port.
 */
async function serve(handler: http.RequestListener) {
  const server = http.createServer(handler)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return { base: `http://127.0.0.1:${port}`, close: () => void server.close() }
}

test.group('Assistants: client metadata documents', () => {
  test('MCP-3 a client ID on a loopback, private or local address is refused without connecting', async ({
    assert,
  }) => {
    /**
     * The addresses checked, at the lookup that precedes any connection:
     * a host name resolving to the loopback is refused there.
     */
    const checked: string[] = []
    const service = new (class extends ClientMetadataService {
      protected isAllowedAddress(address: string) {
        checked.push(address)
        return super.isAllowedAddress(address)
      }
    })()

    for (const clientId of [
      'https://127.0.0.1/client.json',
      'https://10.0.0.5/client.json',
      'https://192.168.1.10/client.json',
      'https://169.254.169.254/latest/meta-data',
      'https://[::1]/client.json',
      'https://[::ffff:127.0.0.1]/client.json',
      'https://localhost/client.json',
    ]) {
      await assert.rejects(
        () => service.resolve(clientId, 'https://assistant.example.com/callback'),
        /unreachable_client_document/
      )
    }
    assert.includeMembers(checked, ['127.0.0.1', '10.0.0.5', '::1'])
  })

  test('MCP-3 the addresses the instance may connect to are public ones only', ({ assert }) => {
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '172.16.0.1',
      '192.168.0.1',
      '169.254.1.1',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      '::',
      'fc00::1',
      'fe80::1',
      '::ffff:10.0.0.1',
    ]) {
      assert.isFalse(isPublicAddress(address), address)
    }
    for (const address of ['93.184.216.34', '160.79.104.1', '2606:4700::1111']) {
      assert.isTrue(isPublicAddress(address), address)
    }
  })

  test('MCP-3 a redirection of the document is not followed', async ({ assert, cleanup }) => {
    let followed = false
    const { base, close } = await serve((request, response) => {
      if (request.url === '/target.json') {
        followed = true
      }
      response.writeHead(302, { location: '/target.json' }).end()
    })
    cleanup(close)
    const service = new LoopbackClientMetadataService()

    await assert.rejects(
      () => service.resolve(`${base}/client.json`, 'https://assistant.example.com/callback'),
      /unreachable_client_document/
    )
    assert.isFalse(followed)
  })

  test('MCP-2 a document too big, not JSON, or for another client ID is refused', async ({
    assert,
    cleanup,
  }) => {
    const redirectUri = 'https://assistant.example.com/callback'
    const { base, close } = await serve((request, response) => {
      const clientId = `${base}${request.url}`
      const documents: Record<string, [string, string]> = {
        '/big.json': [
          'application/json',
          JSON.stringify({
            client_id: clientId,
            redirect_uris: [redirectUri],
            pad: 'x'.repeat(20000),
          }),
        ],
        '/html.json': [
          'text/html',
          JSON.stringify({ client_id: clientId, redirect_uris: [redirectUri] }),
        ],
        '/broken.json': ['application/json', '{'],
        '/other.json': [
          'application/json',
          JSON.stringify({ client_id: `${base}/else.json`, redirect_uris: [redirectUri] }),
        ],
        '/good.json': [
          'application/json',
          JSON.stringify({
            client_id: clientId,
            client_name: '  Good  ',
            redirect_uris: [redirectUri],
          }),
        ],
      }
      const [type, body] = documents[request.url!] ?? ['application/json', '{}']
      response.writeHead(200, { 'content-type': type }).end(body)
    })
    cleanup(close)
    const service = new LoopbackClientMetadataService()

    for (const path of ['/big.json', '/html.json', '/broken.json', '/other.json']) {
      await assert.rejects(() => service.resolve(`${base}${path}`, redirectUri))
    }
    const client = await service.resolve(`${base}/good.json`, redirectUri)
    assert.deepEqual(client, {
      clientId: `${base}/good.json`,
      clientName: 'Good',
      host: new URL(base).host,
      redirectUri,
    })
  })
})
