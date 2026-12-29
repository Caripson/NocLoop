import { z } from 'zod'
import { audience, locale, packet, type Audience, type Lang, type Packet } from '../contracts/model.ts'
import { duration, line, stamp, tx } from './format.ts'

const cell = z.string().min(1).max(512)
export const evidenceSchema = z
  .strictObject({
    version: z.literal(1),
    lang: locale,
    scope: audience,
    phase: z.enum(['open', 'resolved']),
    title: cell,
    audienceLabel: z.string().min(1).max(1024),
    fields: z
      .array(z.tuple([cell, cell]))
      .min(9)
      .max(19),
    latency: z.array(z.number().nonnegative().nullable()).max(24),
    caption: z.string().min(1).max(2048).nullable(),
  })
  .refine((e) => e.scope !== 'customer' || (!e.latency.length && e.caption === null), 'Customer projection')
export type Evidence = z.infer<typeof evidenceSchema>

export function project(input: Packet, scope: Audience, lang: Lang): Evidence {
  const p = packet.parse(input)
  audience.parse(scope)
  if ((scope === 'customer' || scope === 'supplier') && !p.approved) throw Error('denied')
  const t = tx(locale.parse(lang))
  const timing = p.timing
  // Inconsistent intervals must not be presented as a verified recovery.
  if (
    (p.phase === 'resolved') !== (p.end !== null) ||
    p.start > p.created ||
    (p.success !== null && p.success > p.start) ||
    (p.confirmed !== null && (p.confirmed < p.start || p.confirmed > p.created)) ||
    (p.end !== null && (p.end <= p.start || p.end > p.created)) ||
    (timing &&
      (timing.fetched > p.created ||
        timing.fetched < (p.end ?? p.start) ||
        timing.seen < p.start ||
        timing.seen > (p.confirmed ?? p.created) ||
        (timing.acknowledged !== null && timing.acknowledged > p.created) ||
        (timing.window && (timing.window.from > timing.window.to || timing.window.to > timing.fetched))))
  )
    throw Error('Invalid evidence interval')
  const iso = (at: number) => new Date(at).toISOString()
  const utc = (at: number | null) => (at === null ? t('evidence.unknown') : stamp(at, 'UTC', true) + ' UTC')
  const fields: [string, string][] = [
    [t('evidence.service'), p.alias],
    [t('evidence.status'), p.phase === 'open' ? t('evidence.outage') : t('evidence.restored')],
    [t('evidence.priority'), 'P' + p.priority],
    [t('evidence.providerOnset'), stamp(p.start, p.zone, true) + ' ' + p.zone],
    ['UTC', iso(p.start)],
    [t('evidence.lastVerified'), utc(p.success)],
    [
      p.end === null ? t('evidence.impactSoFar') : t('evidence.providerDuration'),
      duration((p.end ?? p.created) - p.start),
    ],
    [t('evidence.end'), p.end === null ? '—' : iso(p.end)],
    [t('evidence.generated'), iso(p.created)],
  ]
  if (timing) {
    fields.push(
      [
        t('evidence.providerRecord'),
        p.end === null ? t('evidence.confirmedDown') : t('evidence.linkedResolution'),
      ],
      [t('evidence.ageAtCreation'), duration(p.created - timing.fetched)],
    )
  }
  if (scope === 'operator' || scope === 'staff') fields.push([t('evidence.owner'), p.owner])
  if (scope === 'operator' || scope === 'supplier') fields.push([t('evidence.supplier'), p.supplier])
  if (scope !== 'customer') fields.push([t('evidence.nextAction'), p.next])
  if (scope === 'operator') {
    if (timing) fields.push([t('evidence.firstSeen'), utc(timing.seen)])
    fields.push([t('evidence.locallyConfirmed'), utc(p.confirmed)])
    if (timing?.acknowledged != null) fields.push([t('evidence.acknowledged'), utc(timing.acknowledged)])
    if (timing?.snoozedUntil != null) fields.push([t('evidence.snoozedUntil'), utc(timing.snoozedUntil)])
  }
  const latency = scope === 'customer' ? [] : p.latency
  const samples = latency.filter((x): x is number => x !== null)
  const period = timing?.window
    ? stamp(timing.window.from, 'UTC', true) + ' – ' + utc(timing.window.to)
    : t('evidence.recentSamples')
  const caption = samples.length
    ? [
        t('evidence.timeSeries'),
        Math.round(Math.min(...samples)) + '–' + Math.round(Math.max(...samples)) + ' ms',
        samples.length + '/' + latency.length + ' ' + t('evidence.samples'),
        period,
      ].join(' · ')
    : null
  return evidenceSchema.parse({
    version: 1,
    lang,
    scope,
    phase: p.phase,
    title: t('evidence.regeneratedIncidentView'),
    audienceLabel: t('evidence.audience') + ' · ' + t(`report.${scope}`),
    fields,
    latency,
    caption,
  })
}

const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export function textReport(e: Evidence) {
  return [
    e.title,
    e.audienceLabel,
    ...e.fields.map(([k, v]) => k + ' · ' + v),
    ...(e.caption ? [e.caption] : []),
  ].join('\n')
}
export function htmlReport(e: Evidence) {
  return (
    '<!doctype html><html lang="' +
    e.lang +
    '"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><title>' +
    escape(e.title) +
    '</title><h1>' +
    escape(e.title) +
    '</h1><p>' +
    escape(e.audienceLabel) +
    '</p><dl>' +
    e.fields.map(([k, v]) => '<dt>' + escape(k) + '</dt><dd>' + escape(v) + '</dd>').join('') +
    '</dl>' +
    (e.caption ? '<p>' + escape(e.caption) + '</p>' : '') +
    '</html>'
  )
}

// Use a fixed layout in both renderers. Keep the unshortened text in the other exports.
function fit(text: string, max: number, width: number, minimum: number) {
  const chars = Array.from(text)
  const weights = chars.map((c) =>
    /[ilI1. :,·|]/.test(c)
      ? 0.38
      : /[0-9]/.test(c)
        ? 0.61
        : /[a-zåäö]/.test(c)
          ? 0.65
          : /[A-ZÅÄÖ]/.test(c) && !/[MW]/.test(c)
            ? 0.8
            : 1.13,
  )
  let units = weights.reduce((sum, w) => sum + w, 0)
  const size = Math.max(minimum, Math.min(max, Math.floor(width / units)))
  if (units * size <= width) return { value: text, size }
  while (chars.length && (units + 1.1) * size > width) {
    units -= weights.pop()!
    chars.pop()
  }
  return { value: chars.join('') + '…', size }
}
export function svgReport(e: Evidence, font?: string) {
  const accent = e.phase === 'open' ? '#ff826d' : '#65ddce'
  const muted = '#b4c4d2',
    ink = '#f6f7fa'
  const text = (
    x: number,
    y: number,
    n: number,
    s: string,
    c: string,
    width: number,
    min = 18,
    end = false,
  ) => {
    const { size, value } = fit(s, n, width, min)
    return (
      '<text x="' +
      x +
      '" y="' +
      y +
      '" font-size="' +
      size +
      '" fill="' +
      c +
      '"' +
      (end ? ' text-anchor="end"' : '') +
      '>' +
      escape(value) +
      '</text>'
    )
  }
  const path = line(e.latency, 385, 54)
  const fields = e.fields.slice(3)
  const stride = Math.min(108, Math.floor(560 / Math.ceil(fields.length / 2)))
  const divider = (y: number) => '<path d="M68 ' + y + 'h1464" stroke="#384451" stroke-width="2"/>'
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">' +
    (font ? '<style>@font-face{font-family:Lato;src:url(' + font + ') format("truetype")}</style>' : '') +
    '<rect width="1600" height="900" fill="#10151b"/><rect width="16" height="900" fill="' +
    accent +
    '"/><g font-family="Lato">' +
    text(70, 65, 29, e.title, muted, 810) +
    text(1530, 67, 40, e.fields[2][1] + ' · ' + e.fields[1][1], accent, 610, 22, true) +
    text(70, 154, 70, e.fields[0][1], ink, 1450, 32) +
    divider(192) +
    fields
      .map(([k, v], i) => {
        const x = 70 + (i % 2) * 758,
          y = 232 + Math.floor(i / 2) * stride
        return (
          text(x, y, Math.min(24, Math.floor(stride * 0.3)), k, muted, 690, 17) +
          text(
            x,
            y + Math.min(43, Math.floor(stride * 0.47)),
            Math.min(32, Math.floor(stride * 0.41)),
            v,
            ink,
            690,
          )
        )
      })
      .join('') +
    divider(793) +
    text(70, e.caption ? 830 : 855, 26, e.audienceLabel, accent, 1030) +
    (e.caption ? text(70, 868, 24, e.caption, muted, 1030, 17) : '') +
    (path
      ? '<path d="' +
        path +
        '" transform="translate(1135 824)" stroke="' +
        accent +
        '" stroke-width="4" fill="none"/>'
      : '') +
    '</g></svg>'
  )
}
