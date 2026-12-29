import { test } from '@japa/runner'
import { type BatchPhoto, type Outcome, sendablePhotos, sendBatch } from '#helpers/photo_batch'

/**
 * How the windows "Add photos" and "Sending the photos" send
 * (docs/features/22-gallery.md, docs/features/23-log-photos.md).
 */

const MESSAGES = { tooLarge: 'Too large', server: 'Server error', network: 'Offline' }
const FULL = '10 photos at most per entry.'

const ADDED: Outcome = { kind: 'added' }
const OFFLINE: Outcome = { kind: 'stopped', offline: true }
const refused = (errors: Record<string, string>): Outcome => ({
  kind: 'refused',
  tooLarge: false,
  errors,
})

type NamedPhoto = BatchPhoto & { name: string }

function photosNamed(...names: string[]): NamedPhoto[] {
  return names.map((name) => ({ name, status: 'ready', progress: 0, blocked: null, errors: {} }))
}

/**
 * Sends the photos, each with its outcome, and tells which ones left.
 */
async function send(
  photos: NamedPhoto[],
  outcomes: Record<string, Outcome>,
  { correctable = false, abortAfter = '' } = {}
) {
  const controller = new AbortController()
  const sent: string[] = []
  const result = await sendBatch(photos, {
    correctable,
    signal: controller.signal,
    messages: MESSAGES,
    onProgress: () => {},
    send: async ({ name }) => {
      sent.push(name)
      if (name === abortAfter) controller.abort()
      return outcomes[name] ?? ADDED
    },
  })
  return { ...result, sent }
}

test.group('Photos: sending', () => {
  test('a photo refused keeps its reason, the next ones leave, and it is not sent again', async ({
    assert,
  }) => {
    const photos = photosNamed('a', 'b', 'c')

    const first = await send(photos, { b: refused({ logEntryId: FULL }) })

    assert.deepEqual(first, { added: 2, stopReason: null, sent: ['a', 'b', 'c'] })
    assert.equal(photos[1].blocked, FULL)
    assert.isEmpty(sendablePhotos(photos))
    assert.deepEqual(await send(photos, {}), { added: 0, stopReason: null, sent: [] })
  })

  test('a lost connection stops the batch, and only the photos stopped are sent again', async ({
    assert,
  }) => {
    const photos = photosNamed('a', 'b', 'c', 'd')

    const first = await send(photos, { b: refused({ image: 'Unreadable' }), c: OFFLINE })
    assert.deepEqual(first, { added: 1, stopReason: 'Offline', sent: ['a', 'b', 'c'] })

    const retry = await send(photos, {})
    assert.deepEqual(retry, { added: 2, stopReason: null, sent: ['c', 'd'] })
  })

  test('an entry deleted meanwhile stops the batch with the message of the server', async ({
    assert,
  }) => {
    const message = 'This entry no longer exists.'
    const result = await send(photosNamed('a', 'b', 'c'), {
      b: { kind: 'stopped', offline: false, message },
    })

    assert.deepEqual(result, { added: 1, stopReason: message, sent: ['a', 'b'] })
  })

  test('once abandoned, no other photo leaves', async ({ assert }) => {
    const result = await send(photosNamed('a', 'b', 'c'), {}, { abortAfter: 'a' })

    assert.deepEqual(result.sent, ['a'])
  })

  test('in "Add photos", a photo refused for its date can be corrected and sent again, not one refused for its file', async ({
    assert,
  }) => {
    const photos = photosNamed('a', 'b')
    const options = { correctable: true }

    await send(
      photos,
      { a: refused({ takenOn: 'In the future' }), b: refused({ image: 'Unreadable' }) },
      options
    )

    assert.deepEqual(photos[0].errors, { takenOn: 'In the future' })
    assert.isNull(photos[0].blocked)
    assert.equal(photos[1].blocked, 'Unreadable')
    const retry = await send(photos, {}, options)
    assert.deepEqual(retry.sent, ['a'])
  })
})
