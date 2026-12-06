import vine from '@vinejs/vine'
import { decimalsOf, isDecimal, parseMeasureValue } from '#validators/rules/measure_value'

type Options = {
  /**
   * Largest quantity accepted.
   */
  max: number
  /**
   * Most decimals accepted, trailing zeros excluded.
   */
  decimals: number
}

/**
 * A quantity entered as text, like the values of a reading (volume, dose;
 * docs/features/13-log.md): a number above 0, with a comma or a point, up
 * to a maximum and with a number of decimals at most. An empty value is
 * an empty field.
 */
export const quantity = vine.createRule((value, options: Options, field) => {
  if (typeof value !== 'string' || value === '') {
    return
  }
  if (!isDecimal(value)) {
    field.report('The {{ field }} field must be a number', 'number', field)
    return
  }
  const number = parseMeasureValue(value)
  if (number <= 0) {
    field.report('The {{ field }} field must be positive', 'positive', field)
    return
  }
  if (number > options.max) {
    field.report('The {{ field }} field must not be greater than {{ max }}', 'max', field, {
      max: options.max,
    })
    return
  }
  if (decimalsOf(value) > options.decimals) {
    field.report('The {{ field }} field has too many decimals', 'measureDecimals', field, {
      decimals: options.decimals,
    })
  }
})
