import { audience, packet, type Audience, type Lang, type Packet } from '../contracts/model.ts'
import { duration, line, stamp, tx } from './format.ts'
export function project(input: Packet, scope: Audience, lang: Lang) {
  const p = packet.parse(input)
  audience.parse(scope)
  if ((scope === 'customer' || scope === 'supplier') && !p.approved) throw Error('denied')
  const t = tx(lang)
  const fields: [string, string][] = [
    [t('Tjänst', 'Service'), p.alias],
    [t('Status', 'Status'), p.phase === 'open' ? t('Avbrott', 'Outage') : t('Återställd', 'Restored')],
    [t('Prioritet', 'Priority'), 'P' + p.priority],
    [t('Start enligt källan', 'Provider onset'), stamp(p.start, p.zone, true) + ' ' + p.zone],
    ['UTC', new Date(p.start).toISOString()],
    [t('Senast verifierad', 'Last verified'), stamp(p.success, 'UTC', true) + ' UTC'],
    [t('Avbrottstid enligt källan', 'Provider duration'), p.end === null ? '—' : duration(p.end - p.start)],
    [t('Slut', 'End'), p.end === null ? '—' : new Date(p.end).toISOString()],
    [t('Skapad', 'Generated'), new Date(p.created).toISOString()],
  ]
  if (scope === 'operator' || scope === 'staff') fields.push([t('Ansvarig', 'Owner'), p.owner])
  if (scope === 'operator' || scope === 'supplier') fields.push([t('Leverantör', 'Supplier'), p.supplier])
  if (scope !== 'customer') fields.push([t('Nästa åtgärd', 'Next action'), p.next])
  if (scope === 'operator')
    fields.push([t('Bekräftad lokalt', 'Locally confirmed'), stamp(p.confirmed, 'UTC', true) + ' UTC'])
  return {
    version: 1,
    lang,
    scope,
    phase: p.phase,
    title: t('Återskapad incidentvy', 'Regenerated incident view'),
    fields,
    latency: scope === 'customer' ? [] : p.latency,
  }
}
export type Evidence = ReturnType<typeof project>
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export function textReport(e: Evidence) {
  return [e.title, ...e.fields.map(([k, v]) => k + ' · ' + v)].join('\n')
}
export function htmlReport(e: Evidence) {
  return (
    '<!doctype html><html lang="' +
    e.lang +
    '"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><title>' +
    escape(e.title) +
    '</title><h1>' +
    escape(e.title) +
    '</h1><dl>' +
    e.fields.map(([k, v]) => '<dt>' + escape(k) + '</dt><dd>' + escape(v) + '</dd>').join('') +
    '</dl></html>'
  )
}
export function svgReport(e: Evidence, font?: string) {
  const accent = e.phase === 'open' ? '#ff826d' : '#65ddce'
  const text = (x: number, y: number, n: number, s: string, c = '#f6f7fa', max = 36) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    n +
    '" fill="' +
    c +
    '">' +
    escape(s.length > max ? s.slice(0, max - 1) + '…' : s) +
    '</text>'
  const path = line(e.latency, 412, 60)
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">' +
    (font ? '<style>@font-face{font-family:Lato;src:url(' + font + ') format("truetype")}</style>' : '') +
    '<rect width="1600" height="900" fill="#10151b"/><rect width="16" height="900" fill="' +
    accent +
    '"/><g font-family="Lato">' +
    text(70, 80, 32, e.title, '#b3c1cd') +
    text(70, 205, 76, e.fields[0][1], '#ffffff', 26) +
    text(1160, 80, 38, e.fields[2][1] + ' · ' + e.fields[1][1], accent) +
    e.fields
      .slice(3)
      .map(([k, v], i) => {
        const x = 70 + (i % 2) * 760,
          y = 300 + Math.floor(i / 2) * 113
        return text(x, y, 25, k, '#a4b8cb') + text(x, y + 47, 34, v, '#f6f7fa', 34)
      })
      .join('') +
    (path
      ? text(70, 858, 27, 'ms') +
        '<path d="' +
        path +
        '" transform="translate(145 805)" stroke="' +
        accent +
        '" stroke-width="4" fill="none"/>'
      : '') +
    '</g></svg>'
  )
}
