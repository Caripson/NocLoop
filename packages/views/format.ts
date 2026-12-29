import type { Lang, Fault } from '../contracts/model.ts'
import { tx } from '../contracts/language.ts'
export { tx }
export function duration(ms: number) {
  const s = Math.floor(Math.max(0, ms) / 1000)
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
const formats = new Map<string, Intl.DateTimeFormat>()
export function stamp(at: number | null, zone: string, full = false) {
  if (at === null) return '—'
  const k = zone + full
  if (!formats.has(k))
    formats.set(
      k,
      new Intl.DateTimeFormat('sv-SE', {
        timeZone: zone,
        timeStyle: 'medium',
        dateStyle: full ? 'short' : undefined,
      }),
    )
  return formats.get(k)!.format(at)
}
export function reason(fault: Fault, lang: Lang) {
  const t = tx(lang)
  return {
    cold: t('fault.waitingForFreshData'),
    network: t('fault.checkNetworkAndAccess'),
    timeout: t('fault.requestTimedOut'),
    partial: t('fault.incompleteSyncCheckSelection'),
    rate: t('fault.apiRateLimited'),
    auth: t('fault.checkReadOnlyKeyAndPermissions'),
    format: t('fault.unsupportedResponse'),
    clock: t('fault.checkTheDeviceClock'),
    disk: t('fault.storageErrorSyncStopped'),
    offline: t('fault.disconnected'),
    server: t('fault.providerError'),
    conflict: t('fault.conflictingEvidence'),
    gap: t('fault.refreshOverdue'),
  }[fault]
}
export function line(points: (number | null)[], w: number, h: number) {
  const valid = points.filter((n): n is number => n !== null)
  if (!valid.length) return ''
  const min = Math.min(...valid),
    max = Math.max(...valid)
  return points
    .map((n, i) =>
      n === null
        ? ''
        : (!i || points[i - 1] === null ? 'M' : 'L') +
          Math.round((i * w) / Math.max(1, points.length - 1)) +
          ' ' +
          Math.round(max === min ? h / 2 : h - ((n - min) / (max - min)) * h),
    )
    .join(' ')
}
