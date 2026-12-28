/**
 * Sending photos one by one, shared by the window "Add photos" and the one
 * of the photos of an entry (docs/features/22-gallery.md,
 * docs/features/23-log-photos.md). Without browser API: the request itself
 * is given.
 */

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

export interface BatchPhoto {
  status: 'ready' | 'sending' | 'added'
  /** From 0 to 1. */
  progress: number
  /** Why this photo can never be sent. */
  blocked: string | null
  errors: Record<string, string>
}

/** The photo being sent, the number of those of the batch, and the whole from 0 to 1. */
export interface BatchProgress {
  current: number
  total: number
  progress: number
}

export interface BatchOptions<Photo extends BatchPhoto> {
  send: (
    photo: Photo,
    options: { signal: AbortSignal; onProgress: (part: number) => void }
  ) => Promise<Outcome>
  /** Aborted when the user stops the batch. */
  signal: AbortSignal
  onProgress: (progress: BatchProgress) => void
  /** Whether a photo refused for one of its fields can be corrected in the window. */
  correctable: boolean
  messages: { tooLarge: string; server: string; network: string }
}

/**
 * The photos that leave: neither sent, nor refused for good.
 */
export function sendablePhotos<Photo extends BatchPhoto>(photos: Photo[]) {
  return photos.filter(({ blocked, status }) => !blocked && status !== 'added')
}

function refuse(
  photo: BatchPhoto,
  { tooLarge, message, errors }: Extract<Outcome, { kind: 'refused' }>,
  { correctable, messages }: Pick<BatchOptions<BatchPhoto>, 'correctable' | 'messages'>
) {
  const reason =
    errors.image ??
    (correctable ? undefined : Object.values(errors)[0]) ??
    message ??
    (tooLarge ? messages.tooLarge : messages.server)

  photo.errors = errors
  if (tooLarge || errors.image || !correctable) photo.blocked = reason
  else if (Object.keys(errors).length === 0) photo.errors = { image: reason }
}

/**
 * Sends the photos that can be. One that is refused keeps its reason and
 * the next ones leave; a reason that holds for all of them stops the batch
 * and is returned, with the number of photos added.
 */
export async function sendBatch<Photo extends BatchPhoto>(
  photos: Photo[],
  { send, signal, onProgress, correctable, messages }: BatchOptions<Photo>
): Promise<{ added: number; stopReason: string | null }> {
  const leaving = sendablePhotos(photos)
  const total = leaving.length
  let added = 0
  for (const photo of leaving) photo.errors = {}

  for (const [index, photo] of leaving.entries()) {
    if (signal.aborted) break
    onProgress({ current: index + 1, total, progress: index / total })
    photo.status = 'sending'
    photo.progress = 0
    const outcome = await send(photo, {
      signal,
      onProgress: (part) => {
        photo.progress = part
        onProgress({ current: index + 1, total, progress: (index + part) / total })
      },
    })
    photo.status = outcome.kind === 'added' ? 'added' : 'ready'

    if (outcome.kind === 'added') added++
    else if (outcome.kind === 'refused') refuse(photo, outcome, { correctable, messages })
    else {
      const fallback = outcome.offline ? messages.network : messages.server
      return { added, stopReason: outcome.message ?? fallback }
    }
  }
  return { added, stopReason: null }
}
