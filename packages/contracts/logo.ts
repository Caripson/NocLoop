// Only small, static, browser-rendered PNGs may reach a saved screen profile.
// The original filename, metadata, comments and external references are discarded.
export const logoPrefix = 'data:image/png;base64,'
export const logoLimit = logoPrefix.length + 32768
export function canonicalLogo(url: string) {
  if (!url.startsWith(logoPrefix) || url.length > 1024 * 1024) throw Error('logo')
  const raw = atob(url.slice(logoPrefix.length))
  const magic = '\x89PNG\r\n\x1a\n'
  if (!raw.startsWith(magic)) throw Error('logo')
  function number(at: number) {
    let n = 0
    for (let i = 0; i < 4; i++) n = n * 256 + raw.charCodeAt(at + i)
    return n
  }
  let result = magic,
    data = false,
    pos = 8,
    chunks = 0
  while (pos + 12 <= raw.length && ++chunks < 256) {
    const length = number(pos),
      end = pos + 12 + length,
      type = raw.slice(pos + 4, pos + 8)
    if (end > raw.length || !/^[a-zA-Z]{4}$/.test(type)) throw Error('logo')
    if (pos === 8) {
      const width = number(pos + 8),
        height = number(pos + 12)
      if (
        type !== 'IHDR' ||
        length !== 13 ||
        width < 1 ||
        width > 480 ||
        height < 1 ||
        height > 128 ||
        raw.charCodeAt(pos + 16) !== 8 ||
        ![2, 6].includes(raw.charCodeAt(pos + 17)) ||
        raw.slice(pos + 18, pos + 21) !== '\0\0\0'
      )
        throw Error('logo')
    } else if (type === 'IDAT') {
      if (length) data = true
    } else if (type === 'IEND') {
      if (!data || length !== 0 || end !== raw.length) throw Error('logo')
      return logoPrefix + btoa(result + raw.slice(pos, end))
    } else if (type === 'acTL' || type[0] === type[0].toUpperCase()) {
      throw Error('logo')
    } else {
      pos = end
      continue
    }
    result += raw.slice(pos, end)
    pos = end
  }
  throw Error('logo')
}
export function validLogo(url: string) {
  try {
    return url.length <= logoLimit && canonicalLogo(url) === url
  } catch {
    return false
  }
}
