import NotifiedException from '#exceptions/notified_exception'

/**
 * Raised when the file of a photo is missing from the disk or cannot be
 * read: the cover to frame (docs/features/21-tank-shape-and-framing.md), or
 * the photo an assistant asks for (docs/features/23-log-photos.md).
 */
export default class UnreadableImageException extends NotifiedException {
  static code = 'E_UNREADABLE_IMAGE'
  static message = 'The stored image cannot be read'
}
