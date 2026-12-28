/**
 * Rules of the photos of an entry of the log that the server, the pages
 * and the tests share (docs/features/23-log-photos.md).
 */

/** Photos an entry has at most. */
export const MAX_LOG_ENTRY_PHOTOS = 10

/** Photos an entry shows at most: the last one tells how many are not. */
const SHOWN_PHOTOS = 4

/** The anchor of an entry on the activity. */
export function entryAnchor(entryId: string) {
  return `entry-${entryId}`
}

/**
 * Where the activity shows the entry of a photo: from its day, at its
 * anchor.
 */
export function entryPlace({ id, date }: { id: string; date: string }) {
  return { qs: { tab: 'log', date }, hash: `#${entryAnchor(id)}` }
}

export function photoRow<Photo>(photos: Photo[]) {
  const shown = photos.slice(0, SHOWN_PHOTOS)
  return { shown, hidden: photos.length - shown.length }
}

/**
 * The address of a page with a photo of its entries in full screen, or
 * without any: the anchor of an entry goes, it would move the page.
 */
export function photoUrl(url: string, photoId: string | null) {
  const [path, search] = url.split('#')[0].split('?')
  const params = new URLSearchParams(search)
  params.delete('photo')
  if (photoId) params.set('photo', photoId)
  return params.size > 0 ? `${path}?${params}` : path
}

/**
 * The photo of "?photo=" among those of the entries of the page, with the
 * ones before and after it on its entry. Null when no entry has it.
 */
export function openedPhoto<Photo extends { id: string }>(
  url: string,
  entries: { id: string; photos: Photo[] }[]
) {
  const id = new URLSearchParams(url.split('#')[0].split('?')[1]).get('photo')
  if (id === null) return null

  for (const entry of entries) {
    const index = entry.photos.findIndex((photo) => photo.id === id)
    if (index === -1) continue
    return {
      entryId: entry.id,
      photo: entry.photos[index],
      neighbours: {
        previousId: entry.photos[index - 1]?.id ?? null,
        nextId: entry.photos[index + 1]?.id ?? null,
      },
    }
  }
  return null
}

/**
 * What the confirmation says of the photos of an entry to delete: the
 * hidden ones go with it, those of the gallery stay. Null without photo.
 */
export function photosOfDeletion(photos: { inGallery: boolean }[]) {
  const kept = photos.filter(({ inGallery }) => inGallery).length
  const deleted = photos.length - kept
  if (photos.length === 0) return null
  if (kept === 0) return { key: 'log.entry.delete_hidden_photos', data: { count: deleted } }
  if (deleted === 0) return { key: 'log.entry.delete_gallery_photos', data: { count: kept } }
  return { key: 'log.entry.delete_some_photos', data: { deleted, kept } }
}
