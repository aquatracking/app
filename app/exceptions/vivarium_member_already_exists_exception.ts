import NotifiedException from '#exceptions/notified_exception'

/**
 * Raised when two additions of the same member cross: the validator of
 * the second one did not see the first (unique constraint).
 */
export default class VivariumMemberAlreadyExistsException extends NotifiedException {
  static code = 'E_VIVARIUM_MEMBER_ALREADY_EXISTS'
  static message = 'This user is already a member'
}
