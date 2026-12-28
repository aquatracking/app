import NotifiedException from '#exceptions/notified_exception'

/**
 * Raised when choosing a hidden photo as the cover of its vivarium
 * (docs/features/22-gallery.md).
 */
export default class HiddenPhotoException extends NotifiedException {
  static code = 'E_HIDDEN_PHOTO'
  static message = 'This photo is hidden'
}
