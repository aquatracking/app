import NotifiedException from '#exceptions/notified_exception'

/**
 * Raised when regenerating the token of a disabled sensor
 * (docs/features/12-sensors.md): re-enabling it gives a new one.
 */
export default class DeviceDisabledException extends NotifiedException {
  static code = 'E_DEVICE_DISABLED'
  static message = 'This sensor is disabled: re-enable it to get a new token'
}
