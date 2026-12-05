import { AU_KM, C_KM_S, STANDISH, SUN_RADIUS_KM } from './kepler'
import type { Lang } from './types'

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'

function sup(exp: number): string {
  const sign = exp < 0 ? '⁻' : ''
  return sign + String(Math.abs(exp)).replace(/\d/g, (d) => SUP[Number(d)] ?? d)
}

export function sci(n: number, lang: Lang, digits = 3): string {
  if (!Number.isFinite(n)) return '—'
  if (n === 0) return '0'
  const exp = Math.floor(Math.log10(Math.abs(n)))
  const mant = n / 10 ** exp
  const dec = lang === 'es' ? ',' : '.'
  const m = mant.toFixed(digits).replace('.', dec)
  return `${m} × 10${sup(exp)}`
}

export function num(n: number, lang: Lang, digits: number): string {
  return n.toLocaleString(lang === 'es' ? 'es-ES' : 'en-GB', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })
}

export function formatKm(km: number, lang: Lang): string {
  const abs = Math.abs(km)
  if (abs >= 1e8) return `${sci(km, lang, 4)} km`
  if (abs >= 100) return `${num(km, lang, 0)} km`
  if (abs >= 1) return `${num(km, lang, 1)} km`
  return `${num(km * 1000, lang, 0)} m`
}

export function formatAu(au: number, lang: Lang): string {
  const abs = Math.abs(au)
  const unit = lang === 'es' ? 'UA' : 'AU'
  if (abs >= 100) return `${num(au, lang, 1)} ${unit}`
  if (abs >= 1) return `${num(au, lang, 3)} ${unit}`
  if (abs >= 0.01) return `${num(au, lang, 4)} ${unit}`
  return `${formatKm(au * AU_KM, lang)} (${num(au, lang, 6)} ${unit})`
}

export function formatDays(days: number, lang: Lang): string {
  const abs = Math.abs(days)
  if (abs >= 365.25 * 1.5) {
    const y = days / 365.25
    const word = Math.abs(y) >= 1.5 ? (lang === 'es' ? 'años' : 'years') : lang === 'es' ? 'año' : 'year'
    return `${num(y, lang, y >= 100 ? 1 : 2)} ${word}`
  }
  const word = abs >= 1.5 ? (lang === 'es' ? 'días' : 'days') : lang === 'es' ? 'día' : 'day'
  return `${num(days, lang, abs >= 10 ? 1 : 2)} ${word}`
}

export function formatLight(seconds: number, lang: Lang): string {
  const s = Math.abs(seconds)
  if (s < 90) return `${num(s, lang, 1)} s`
  const min = s / 60
  if (min < 90) return `${num(min, lang, 1)} min`
  const h = min / 60
  if (h < 48) return `${num(h, lang, 2)} h`
  return `${num(h / 24, lang, 2)} ${lang === 'es' ? 'días' : 'days'}`
}

export function lightSeconds(au: number): number {
  return (Math.abs(au) * AU_KM) / C_KM_S
}

export const REALTIME_DAYS_PER_SEC = 1 / 86400

export function isRealtime(daysPerSec: number): boolean {
  return Math.abs(daysPerSec * 86400 - 1) < 1e-6
}

export type DateTimeMode = 'none' | 'hm' | 'hms'

export function formatDate(jd: number, lang: Lang, time: DateTimeMode = 'hm'): string {
  const d = new Date(Math.round((jd - 2440587.5) * 86400000))
  const locale = lang === 'es' ? 'es-ES' : 'en-GB'
  const dateText = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(d)
  if (time === 'none') return `${dateText} UTC`
  const timeText = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: time === 'hms' ? '2-digit' : undefined,
    hourCycle: 'h23',
    timeZone: 'UTC',
  }).format(d)
  return `${dateText}, ${timeText} UTC`
}

/** Rate after “1 s =”, e.g. “10 real days”, “10 días reales”, “4.8 h”, “1 s”. */
export function formatSpeed(daysPerSec: number, lang: Lang): string {
  if (isRealtime(daysPerSec)) return '1 s'
  const abs = Math.abs(daysPerSec)
  const seconds = abs * 86400
  if (seconds < 59.5) {
    const s = daysPerSec * 86400
    const whole = Math.abs(s - Math.round(s)) < 1e-6
    const word = lang === 'es' ? (Math.abs(s) === 1 ? 'segundo real' : 'segundos reales') : Math.abs(s) === 1 ? 'real second' : 'real seconds'
    return `${num(s, lang, whole ? 0 : 1)} ${word}`
  }
  const minutes = seconds / 60
  if (minutes < 90) {
    const m = daysPerSec * 1440
    const whole = Math.abs(m - Math.round(m)) < 1e-6
    const one = whole && Math.abs(Math.round(m)) === 1
    const word = lang === 'es' ? (one ? 'minuto real' : 'minutos reales') : one ? 'real minute' : 'real minutes'
    return `${num(m, lang, whole ? 0 : 1)} ${word}`
  }
  if (abs < 1) {
    const hours = daysPerSec * 24
    return `${num(hours, lang, Math.abs(hours) >= 10 ? 0 : 1)} h`
  }
  if (abs >= 365.25) {
    const y = daysPerSec / 365.25
    const word = Math.abs(y) >= 1.5 ? (lang === 'es' ? 'años reales' : 'real years') : (lang === 'es' ? 'año real' : 'real year')
    return `${num(y, lang, y >= 10 ? 1 : 2)} ${word}`
  }
  const word = abs >= 1.5 ? (lang === 'es' ? 'días reales' : 'real days') : (lang === 'es' ? 'día real' : 'real day')
  return `${num(daysPerSec, lang, abs >= 10 ? 0 : 1)} ${word}`
}

export interface Pea {
  peaMm: number
  sunM: number
  nepKm: number
  earthMm: number
}

/** Scale model: Earth mean diameter maps to peaMm millimetres. */
export function peaScale(peaMm: number): Pea {
  const earthDkm = 6371 * 2
  const sunDkm = SUN_RADIUS_KM * 2
  const nepKm = STANDISH.neptune.a0 * AU_KM
  const metersPerKm = (peaMm / 1000) / earthDkm
  return {
    peaMm,
    sunM: sunDkm * metersPerKm,
    nepKm: nepKm * metersPerKm,
    earthMm: peaMm,
  }
}

export function niceScaleAu(auPerPx: number, px = 140): { au: number; px: number } {
  const raw = auPerPx * px
  const pow = 10 ** Math.floor(Math.log10(raw))
  const n = raw / pow
  const nice = n >= 5 ? 5 : n >= 2 ? 2 : 1
  const au = nice * pow
  return { au, px: au / auPerPx }
}
