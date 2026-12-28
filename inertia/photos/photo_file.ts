/** The files of the photos the server accepts. */
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 15 * 1024 * 1024

export const PHOTO_TYPES = TYPES.join(',')

/**
 * The key of the reason why a file is not worth sending, null when it is.
 * Some devices give no type: the server recognizes the content anyway.
 */
export function wrongFile({ name, type, size }: File) {
  const accepted = type ? TYPES.includes(type) : /\.(jpe?g|png|webp)$/i.test(name)
  if (!accepted) return 'photos.upload.wrong_format'
  return size > MAX_BYTES ? 'photos.upload.too_large' : null
}
