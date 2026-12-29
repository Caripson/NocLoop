import type { Lang, Fault } from '../contracts/model.ts'
export const tx = (lang: Lang) => (sv: string, en: string) => (lang === 'sv' ? sv : en)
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
    cold: t('Inväntar ny hämtning', 'Waiting for fresh data'),
    network: t('Kontrollera nät och åtkomst', 'Check network and access'),
    timeout: t('Tidsgränsen passerad', 'Request timed out'),
    partial: t('Ofullständig hämtning. Kontrollera urvalet.', 'Incomplete sync. Check selection.'),
    rate: t('API-gräns nådd', 'API rate limited'),
    auth: t('Kontrollera läsnyckeln och behörigheten', 'Check read-only key and permissions'),
    format: t('Okänt svarsformat', 'Unsupported response'),
    clock: t('Kontrollera enhetens klocka', 'Check the device clock'),
    disk: t('Lagringsfel. Synkronisering stoppad.', 'Storage error. Sync stopped.'),
    offline: t('Anslutningen bruten', 'Disconnected'),
    server: t('Källan svarar med fel', 'Provider error'),
    conflict: t('Motstridiga uppgifter', 'Conflicting evidence'),
    gap: t('Uppdatering saknas', 'Refresh overdue'),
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
