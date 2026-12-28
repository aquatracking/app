import NotifiedException from '#exceptions/notified_exception'

/**
 * Raised when a member hides or deletes the cover, which may have been
 * chosen after the request was authorized (docs/features/22-gallery.md):
 * the same message as the refusals of VivariumPolicy.
 */
export default class ReservedCoverException extends NotifiedException {
  static code = 'E_VIVARIUM_OWNER_ONLY'
  static message = 'Reserved to the owner of the vivarium'
}
