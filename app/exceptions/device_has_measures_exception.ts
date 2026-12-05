import NotifiedException from '#exceptions/notified_exception'

/**
 * Raised when deleting a sensor that has measures
 * (docs/features/12-sensors.md): it is disabled instead, so that its
 * measures keep naming it.
 */
export default class DeviceHasMeasuresException extends NotifiedException {
  static code = 'E_DEVICE_HAS_MEASURES'
  static message = 'This sensor has measures: disable it instead'
}
