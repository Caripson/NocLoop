// datetime-local has neither an offset nor a time zone. Round-trip candidates
// against the selected zone so a DST gap or fold cannot silently change a window.
const formats = new Map<string, Intl.DateTimeFormat>()
export function civil(at: number, zone: string) {
  if (!formats.has(zone))
    formats.set(
      zone,
      new Intl.DateTimeFormat('sv-SE', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    )
  const parts = Object.fromEntries(
    formats
      .get(zone)!
      .formatToParts(at)
      .map((v) => [v.type, v.value]),
  )
  return parts.year + '-' + parts.month + '-' + parts.day + 'T' + parts.hour + ':' + parts.minute
}
export function instantFor(value: string, zone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw Error('local-time')
  const epoch = Date.parse(value + ':00Z')
  if (!Number.isSafeInteger(epoch) || epoch < 0 || new Date(epoch).toISOString().slice(0, 16) !== value)
    throw Error('local-time')
  const exact = new Set<number>()
  for (const delta of [-36, 0, 36]) {
    const sample = epoch + delta * 3600000
    const offset = Date.parse(civil(sample, zone) + ':00Z') - sample
    const candidate = epoch - offset
    if (civil(candidate, zone) === value) exact.add(candidate)
  }
  if (exact.size !== 1) throw Error('local-time')
  return [...exact][0]
}
