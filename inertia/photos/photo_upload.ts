import { urlFor } from '~/client'
import type { Crop } from '~/photos/crop'
import type { Outcome } from '#helpers/photo_batch'

/** A photo of the gallery. */
interface GalleryPhoto {
  file: File
  takenOn: string
  caption: string
  crop: Crop | null
}

/** A photo of an entry of the log, which gives it its date. */
interface EntryPhoto {
  file: File
  logEntryId: string
  inGallery: boolean
}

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
  photo: GalleryPhoto | EntryPhoto,
  { onProgress, signal }: { onProgress: (part: number) => void; signal: AbortSignal }
): Promise<Outcome> {
  const body = new FormData()
  body.append('image', photo.file)
  if ('logEntryId' in photo) {
    body.append('logEntryId', photo.logEntryId)
    body.append('inGallery', photo.inGallery ? '1' : '0')
  } else {
    body.append('takenOn', photo.takenOn)
    body.append('caption', photo.caption)
    if (photo.crop) {
      body.append('cropX', String(photo.crop.x))
      body.append('cropY', String(photo.crop.y))
      body.append('cropWidth', String(photo.crop.width))
      body.append('cropHeight', String(photo.crop.height))
    }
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
