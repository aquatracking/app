import NotifiedException from '#exceptions/notified_exception'

/**
 * Raised when the photo being framed is no longer the cover of the vivarium
 * (docs/features/21-tank-shape-and-framing.md).
 */
export default class ImageChangedException extends NotifiedException {
  static code = 'E_IMAGE_CHANGED'
  static message = 'The image has changed'
}
