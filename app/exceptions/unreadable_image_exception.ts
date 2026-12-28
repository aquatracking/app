import NotifiedException from '#exceptions/notified_exception'

/**
 * Raised when the stored image of a vivarium, to be framed, is missing
 * from the disk or cannot be read (docs/features/21-tank-shape-and-framing.md).
 */
export default class UnreadableImageException extends NotifiedException {
  static code = 'E_UNREADABLE_IMAGE'
  static message = 'The stored image cannot be read'
}
