import { Exception } from '@adonisjs/core/exceptions'

/**
 * Raised when adding a photo to an entry of the log that is not one of the
 * vivarium, or no more (docs/features/23-log-photos.md). Answered in JSON
 * by HttpExceptionHandler, apart from a missing vivarium.
 */
export default class LogEntryNotFoundException extends Exception {
  static status = 404
  static code = 'E_LOG_ENTRY_NOT_FOUND'
  static message = 'The log entry does not exist'
}
