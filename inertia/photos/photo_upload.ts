import { urlFor } from '~/client'
import type { Crop } from '~/photos/crop'

export interface PhotoToSend {
  file: File
  takenOn: string
  caption: string
  crop: Crop | null
}

/**
 * What became of a photo (docs/features/22-gallery.md, "Erreurs"): added;
 * refused, and the next ones leave; or stopped, as the next ones would
 * fail too. The messages of the server are in the language of the user;
 * without any (the page of a proxy), the window has its own.
 */
export type Outcome =
  | { kind: 'added' }
  | { kind: 'refused'; tooLarge: boolean; message?: string; errors: Record<string, string> }
  | { kind: 'stopped'; offline: boolean; message?: string }

/**
 * The token that AdonisJS shield keeps in a cookie, as the Inertia client
 * and the one of Transmit send it.
 */
function csrfToken() {
  const [, token] = /(?:^|;\s*)XSRF-TOKEN=([^;]*)/.exec(document.cookie) ?? []
  return token ? decodeURIComponent(token) : null
}

function parse(text: string): { message?: unknown; errors?: unknown } {
  try {
    const body: unknown = JSON.parse(text)
    return body && typeof body === 'object' ? body : {}
  } catch {
    return {}
  }
}

function outcomeOf(status: number, text: string): Outcome {
  if (status === 201) return { kind: 'added' }

  const body = parse(text)
  const message = typeof body.message === 'string' ? body.message : undefined
  if (status !== 422 && status !== 413) return { kind: 'stopped', offline: false, message }

  const errors = Array.isArray(body.errors)
    ? (body.errors as { field: string; message: string }[])
    : []
  return {
    kind: 'refused',
    tooLarge: status === 413,
    message,
    errors: Object.fromEntries(errors.map((error) => [error.field, error.message])),
  }
}

/**
 * Sends one photo, which "fetch" would do without its progress (from 0 to
 * 1). Aborted by the signal, it is as if the network was cut.
 */
export function sendPhoto(
  vivariumId: string,
  { file, takenOn, caption, crop }: PhotoToSend,
  { onProgress, signal }: { onProgress: (part: number) => void; signal: AbortSignal }
): Promise<Outcome> {
  const body = new FormData()
  body.append('image', file)
  body.append('takenOn', takenOn)
  body.append('caption', caption)
  if (crop) {
    body.append('cropX', String(crop.x))
    body.append('cropY', String(crop.y))
    body.append('cropWidth', String(crop.width))
    body.append('cropHeight', String(crop.height))
  }

  return new Promise((resolve) => {
    const request = new XMLHttpRequest()
    const cut = () => resolve({ kind: 'stopped', offline: true })
    request.upload.onprogress = ({ loaded, total }) => onProgress(total > 0 ? loaded / total : 0)
    request.onload = () => resolve(outcomeOf(request.status, request.responseText))
    request.onerror = cut
    request.onabort = cut
    signal.addEventListener('abort', () => request.abort(), { once: true })

    request.open('POST', urlFor('photos.store', { id: vivariumId }))
    request.setRequestHeader('Accept', 'application/json')
    const token = csrfToken()
    if (token) request.setRequestHeader('X-XSRF-TOKEN', token)
    request.send(body)
  })
}
