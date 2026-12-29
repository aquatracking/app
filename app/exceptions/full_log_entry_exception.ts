import { Exception } from '@adonisjs/core/exceptions'

/**
 * Raised when adding a photo to an entry of the log that already has the
 * most it can (docs/features/23-log-photos.md), counted under lock.
 * Answered in JSON by HttpExceptionHandler.
 */
export default class FullLogEntryException extends Exception {
  static status = 422
  static code = 'E_LOG_ENTRY_FULL'
  static message = 'The log entry has too many photos'
}
