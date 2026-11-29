import type http from 'node:http'
import https from 'node:https'
import { BlockList, isIP } from 'node:net'
import { lookup as dnsLookup, type LookupAddress } from 'node:dns'
import type { LookupFunction } from 'node:net'
import InvalidOauthClientException from '#exceptions/invalid_oauth_client_exception'

/**
 * What the instance knows of the client of an assistant, read from its
 * Client ID Metadata Document (docs/features/08-mcp.md).
 */
export interface OAuthClient {
  /**
   * HTTPS URL of the document, which identifies the client.
   */
  clientId: string
  /**
   * Name declared by the client, or the host of "clientId" without one.
   */
  clientName: string
  /**
   * Host of "clientId", always shown next to the name, which the client
   * chooses itself.
   */
  host: string
  redirectUri: string
}

const TIMEOUT_MS = 5000
const MAX_BYTES = 10 * 1024
const MAX_NAME_LENGTH = 200
const MAX_CLIENT_ID_LENGTH = 2048
const MAX_REDIRECT_URI_LENGTH = 2048

/**
 * Addresses the instance never connects to when reading a document:
 * loopback, private, link-local, unique local, shared, documentation,
 * benchmarking, multicast and reserved ranges.
 */
const FORBIDDEN_ADDRESSES = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  FORBIDDEN_ADDRESSES.addSubnet(network, prefix, 'ipv4')
}
for (const [network, prefix] of [
  ['::', 96],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  FORBIDDEN_ADDRESSES.addSubnet(network, prefix, 'ipv6')
}

/**
 * Whether the instance may connect to an address. An IPv4-mapped IPv6
 * address ("::ffff:10.0.0.1") is checked as its IPv4 address.
 */
export function isPublicAddress(address: string) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)
  if (mapped) {
    return isPublicAddress(mapped[1])
  }
  const family = isIP(address)
  if (family === 0) {
    return false
  }
  return !FORBIDDEN_ADDRESSES.check(address, family === 4 ? 'ipv4' : 'ipv6')
}

/**
 * Whether an URL may be the redirect URI of a client: HTTPS, or HTTP on
 * the loopback for clients running on the user's computer.
 */
function isAcceptedRedirectUri(value: string) {
  if (value.length > MAX_REDIRECT_URI_LENGTH) {
    return false
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.hash || url.username || url.password) {
    return false
  }
  if (url.protocol === 'https:') {
    return true
  }
  return url.protocol === 'http:' && LOOPBACK_HOSTS.includes(url.hostname)
}

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]']

/**
 * Whether a redirect URI requested matches one the client registered:
 * identical, or, on the loopback over HTTP, identical but for the port.
 * A native client (Claude Code) registers "http://localhost/callback"
 * and listens on a port chosen at each sign-in (RFC 8252, section 7.3).
 */
function matchesRedirectUri(registered: unknown, requested: string) {
  if (typeof registered !== 'string') {
    return false
  }
  if (registered === requested) {
    return true
  }
  let registeredUrl: URL
  let requestedUrl: URL
  try {
    registeredUrl = new URL(registered)
    requestedUrl = new URL(requested)
  } catch {
    return false
  }
  if (
    registeredUrl.protocol !== 'http:' ||
    requestedUrl.protocol !== 'http:' ||
    !LOOPBACK_HOSTS.includes(registeredUrl.hostname)
  ) {
    return false
  }
  registeredUrl.port = ''
  requestedUrl.port = ''
  return registeredUrl.href === requestedUrl.href
}

/**
 * Reads and checks the Client ID Metadata Document of a client
 * (docs/features/08-mcp.md): the "client_id" of an assistant is the HTTPS
 * URL of a JSON document that describes it. The instance fetches a URL
 * chosen by anyone: it never connects to a private or local address (the
 * check runs on the address actually connected to, so a DNS answer cannot
 * change between the check and the connection), follows no redirect, and
 * limits the time and size of the response.
 */
export class ClientMetadataService {
  /**
   * The client of an authorization request, with its checked redirect
   * URI.
   *
   * @throws InvalidOauthClientException when the client or the redirect
   * URI cannot be established: shown on a page of the instance, never
   * sent to the redirect URI
   */
  async resolve(clientId: unknown, redirectUri: unknown): Promise<OAuthClient> {
    if (typeof clientId !== 'string' || !this.isAcceptedClientId(clientId)) {
      throw new InvalidOauthClientException('invalid_client_id')
    }
    if (typeof redirectUri !== 'string' || !isAcceptedRedirectUri(redirectUri)) {
      throw new InvalidOauthClientException('invalid_redirect_uri')
    }

    const document = await this.fetchDocument(clientId)
    if (document.client_id !== clientId) {
      throw new InvalidOauthClientException('invalid_client_document')
    }
    const redirectUris = Array.isArray(document.redirect_uris) ? document.redirect_uris : []
    if (!redirectUris.some((registered) => matchesRedirectUri(registered, redirectUri))) {
      throw new InvalidOauthClientException('invalid_redirect_uri')
    }
    /**
     * The authentication method the client declares is ignored: every
     * client is public here, authenticated by PKCE and its redirect URI
     * only (ChatGPT declares "private_key_jwt" and also accepts "none").
     */

    const host = new URL(clientId).host
    const declaredName = typeof document.client_name === 'string' ? document.client_name.trim() : ''
    return {
      clientId,
      clientName: (declaredName || host).slice(0, MAX_NAME_LENGTH),
      host,
      redirectUri,
    }
  }

  /**
   * A client ID is an HTTPS URL with a path, without credentials nor
   * fragment.
   */
  protected isAcceptedClientId(value: string) {
    if (value.length > MAX_CLIENT_ID_LENGTH) {
      return false
    }
    let url: URL
    try {
      url = new URL(value)
    } catch {
      return false
    }
    return (
      url.protocol === 'https:' &&
      url.pathname !== '/' &&
      !url.hash &&
      !url.username &&
      !url.password
    )
  }

  /**
   * Whether the instance may connect to an address.
   */
  protected isAllowedAddress(address: string) {
    return isPublicAddress(address)
  }

  /**
   * Module of the request: HTTPS, the only scheme of a client ID.
   */
  protected transport(): typeof https | typeof http {
    return https
  }

  /**
   * Resolves a host name like the system does, then refuses the
   * connection when one of its addresses is not allowed.
   */
  protected safeLookup: LookupFunction = (hostname, options, callback) => {
    dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) {
        return callback(error, '', 0)
      }
      if (
        addresses.length === 0 ||
        addresses.some(({ address }) => !this.isAllowedAddress(address))
      ) {
        return callback(
          Object.assign(new Error(`Forbidden address for ${hostname}`), {
            code: 'E_FORBIDDEN_ADDRESS',
          }),
          '',
          0
        )
      }
      if (options.all) {
        return (callback as unknown as (error: null, all: LookupAddress[]) => void)(null, addresses)
      }
      return callback(null, addresses[0].address, addresses[0].family)
    })
  }

  /**
   * The JSON document at the URL, or InvalidOauthClientException.
   */
  protected fetchDocument(clientId: string): Promise<Record<string, unknown>> {
    const url = new URL(clientId)
    /**
     * An IP literal skips the lookup: it is checked here.
     */
    const literal = url.hostname.replace(/^\[|\]$/g, '')
    if (isIP(literal) !== 0 && !this.isAllowedAddress(literal)) {
      return Promise.reject(new InvalidOauthClientException('unreachable_client_document'))
    }

    return new Promise((resolve, reject) => {
      const fail = () => reject(new InvalidOauthClientException('unreachable_client_document'))
      const request = this.transport().get(
        url,
        {
          lookup: this.safeLookup,
          timeout: TIMEOUT_MS,
          headers: { accept: 'application/json' },
        },
        (response) => {
          const type = response.headers['content-type'] ?? ''
          if (response.statusCode !== 200 || !/^application\/(.+\+)?json\b/i.test(type)) {
            response.resume()
            return fail()
          }
          const chunks: Buffer[] = []
          let size = 0
          response.on('data', (chunk: Buffer) => {
            size += chunk.length
            if (size > MAX_BYTES) {
              request.destroy()
              return fail()
            }
            chunks.push(chunk)
          })
          response.on('error', fail)
          response.on('end', () => {
            try {
              const document = JSON.parse(Buffer.concat(chunks).toString('utf8'))
              if (document === null || typeof document !== 'object' || Array.isArray(document)) {
                return reject(new InvalidOauthClientException('invalid_client_document'))
              }
              resolve(document)
            } catch {
              reject(new InvalidOauthClientException('invalid_client_document'))
            }
          })
        }
      )
      /**
       * The whole exchange, not only each socket inactivity, is limited.
       */
      const deadline = setTimeout(() => request.destroy(), TIMEOUT_MS)
      request.on('close', () => clearTimeout(deadline))
      request.on('timeout', () => request.destroy())
      request.on('error', fail)
    })
  }
}
