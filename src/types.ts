import type { FixedOrbit } from './data/orbits'

export type Lang = 'es' | 'en'

export interface Txt {
  es: string
  en: string
}

export type Cat =
  | 'star'
  | 'planet'
  | 'dwarf'
  | 'candidate'
  | 'moon'
  | 'asteroid'
  | 'centaur'
  | 'comet'
  | 'kbo'
  | 'visitor'
  | 'zone'

export interface MoonOrbit {
  aKm: number
  e: number
  /** Inclination to the parent equator, degrees (NASA satellite sheets). */
  iDeg: number
  periodDays: number
  /** When true, primary and secondary both orbit the barycenter. */
  mutual?: boolean
}

export interface RingSpec {
  innerKm: number
  outerKm: number
  inner2Km?: number
  outer2Km?: number
  note: Txt
}

export interface Body {
  id: string
  cat: Cat
  name: Txt
  blurb: Txt
  parent?: string
  /** Volumetric mean radius used for the sphere. Null: locator only, size unknown or not drawn. */
  radiusKm: number | null
  /** Equatorial radius when it differs and comes from a NASA diameter. */
  eqRadiusKm?: number
  /** Axis string, already including what the numbers are (radii or diameters). */
  axes?: string
  massKg: number | null
  /** Quoted NASA surface gravity (m/s²). Otherwise the panel uses GM/R². */
  gravityMs2?: number
  temp?: Txt
  obliquityDeg?: number
  /** Sidereal rotation, hours. Negative = retrograde. */
  rotHours?: number
  /** Use STANDISH[id] (Earth = Earth–Moon barycenter). */
  standish?: boolean
  /** Key into ORBITS (heliocentric two-body). */
  orbitId?: string
  /** The heliocentric elements describe the system barycenter. */
  barycenter?: boolean
  moon?: MoonOrbit
  rings?: RingSpec
  /** True-AU camera distance used to frame a zone from the Sun. */
  frameAu?: number
  approxRadius?: boolean
  approxMass?: boolean
  texture: string
  /** Key into i18n notes. */
  note: string
  /** Extra search tokens. */
  search?: string
}

export type OrbitRef = FixedOrbit
