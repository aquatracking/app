import {
  VIVARIUM_KINDS,
  WATER_TYPES,
  type VivariumKind,
  type VivariumProfile,
  type WaterType,
} from '#models/vivarium'

/**
 * An entry of the catalog of measure types (ADR 0005,
 * docs/features/05-tracked-measures.md). Its label and description are
 * the translations "measure_types.<code>.label" and ".description".
 */
export interface MeasureTypeDefinition {
  /**
   * Stable: key of the translations and of the "measure_types" row.
   */
  code: string
  /**
   * Empty for a value without unit (pH, specific gravity).
   */
  unit: string
  /**
   * Maximum precision accepted on entry and shown, not a forced format:
   * values are stored as entered and shown without trailing zeros.
   */
  decimals: number
  /**
   * Bounds of plausibility: a value outside them is an entry error.
   */
  min: number
  max: number
  /**
   * Minimum span of the value axis of a chart or a sparkline, centred on
   * the values, so that a small variation does not fill its height
   * (docs/features/07-charts.md). Independent of "decimals".
   */
  minSpan: number
  /**
   * Profiles that track the type by default: vivariums of these kinds,
   * whatever their water type and climate, and vivariums with one of
   * these water types (aquariums, aquatic part of paludariums).
   */
  defaultFor: { kinds?: readonly VivariumKind[]; waterTypes?: readonly WaterType[] }
  /**
   * A type that is no longer offered. An entry is never removed: a
   * retired one keeps its rules for the vivariums and measures that use it.
   */
  retired?: boolean
}

/**
 * The catalog, in display order.
 */
export const MEASURE_TYPES: readonly MeasureTypeDefinition[] = [
  {
    code: 'temperature',
    unit: '°C',
    decimals: 1,
    min: -10,
    max: 60,
    minSpan: 2,
    defaultFor: { kinds: VIVARIUM_KINDS },
  },
  {
    code: 'ph',
    unit: '',
    decimals: 2,
    min: 0,
    max: 14,
    minSpan: 0.5,
    defaultFor: { waterTypes: WATER_TYPES },
  },
  {
    code: 'gh',
    unit: '°dGH',
    decimals: 0,
    min: 0,
    max: 50,
    minSpan: 4,
    defaultFor: { waterTypes: ['fresh'] },
  },
  {
    code: 'kh',
    unit: '°dKH',
    decimals: 1,
    min: 0,
    max: 50,
    minSpan: 2,
    defaultFor: { waterTypes: WATER_TYPES },
  },
  {
    code: 'no2',
    unit: 'mg/L',
    decimals: 3,
    min: 0,
    max: 50,
    minSpan: 0.5,
    defaultFor: { waterTypes: ['fresh', 'brackish'] },
  },
  {
    code: 'no3',
    unit: 'mg/L',
    decimals: 1,
    min: 0,
    max: 500,
    minSpan: 10,
    defaultFor: { waterTypes: WATER_TYPES },
  },
  { code: 'nh3', unit: 'mg/L', decimals: 2, min: 0, max: 50, minSpan: 0.5, defaultFor: {} },
  {
    code: 'po4',
    unit: 'mg/L',
    decimals: 3,
    min: 0,
    max: 50,
    minSpan: 0.1,
    defaultFor: { waterTypes: ['salt'] },
  },
  {
    code: 'salinity',
    unit: 'ppt',
    decimals: 1,
    min: 0,
    max: 50,
    minSpan: 2,
    defaultFor: { waterTypes: ['brackish', 'salt'] },
  },
  {
    code: 'specific_gravity',
    unit: '',
    decimals: 3,
    min: 1,
    max: 1.04,
    minSpan: 0.004,
    defaultFor: {},
  },
  {
    code: 'ca',
    unit: 'mg/L',
    decimals: 0,
    min: 0,
    max: 1000,
    minSpan: 50,
    defaultFor: { waterTypes: ['salt'] },
  },
  {
    code: 'mg',
    unit: 'mg/L',
    decimals: 0,
    min: 0,
    max: 3000,
    minSpan: 100,
    defaultFor: { waterTypes: ['salt'] },
  },
  { code: 'co2', unit: 'mg/L', decimals: 0, min: 0, max: 200, minSpan: 10, defaultFor: {} },
  { code: 'fe', unit: 'mg/L', decimals: 2, min: 0, max: 10, minSpan: 0.1, defaultFor: {} },
  {
    code: 'conductivity',
    unit: 'µS/cm',
    decimals: 0,
    min: 0,
    max: 100000,
    minSpan: 100,
    defaultFor: {},
  },
  {
    code: 'humidity',
    unit: '%',
    decimals: 0,
    min: 0,
    max: 100,
    minSpan: 10,
    defaultFor: { kinds: ['terrarium', 'paludarium'] },
  },
  {
    code: 'illuminance',
    unit: 'lux',
    decimals: 0,
    min: 0,
    max: 200000,
    minSpan: 1000,
    defaultFor: {},
  },
]

/**
 * Access to the catalog, resolved from the container so that tests can
 * swap it for another list of entries.
 */
export class MeasureTypeCatalog {
  constructor(readonly entries: readonly MeasureTypeDefinition[] = MEASURE_TYPES) {}

  find(code: string) {
    return this.entries.find((entry) => entry.code === code)
  }

  /**
   * Entries that can still be added to a vivarium.
   */
  offered() {
    return this.entries.filter((entry) => !entry.retired)
  }

  /**
   * Entries tracked by default by a profile, in catalog order.
   */
  defaultsFor(profile: VivariumProfile) {
    return this.offered().filter(({ defaultFor }) => {
      if (defaultFor.kinds?.includes(profile.kind)) {
        return true
      }
      return profile.waterType !== null && !!defaultFor.waterTypes?.includes(profile.waterType)
    })
  }
}
