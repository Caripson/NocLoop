import { canonicalLogo, logoLimit, logoPrefix } from '../../packages/contracts/logo.ts'
import { themeFile, type Theme } from '../../packages/contracts/model.ts'
import { uniqueJSON } from '../../packages/contracts/json.ts'

export function exportTheme(theme: Theme) {
  const data = themeFile.parse({ version: 1, theme })
  return new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' })
}
export async function importTheme(file: File): Promise<Theme> {
  if (!file.size || file.size > 36 * 1024) throw Error('theme')
  const { theme } = themeFile.parse(uniqueJSON(await file.text()))
  if (theme.logo) {
    // Decode and redraw the same way as for a new upload before it can enter the profile.
    const bytes = Uint8Array.from(atob(theme.logo.slice(logoPrefix.length)), (s) => s.charCodeAt(0))
    theme.logo = await renderLogo(new File([bytes], 'logo.png', { type: 'image/png' }))
  }
  return theme
}

function limitPixels(width: number, height: number) {
  if (!width || !height || width * height > 16_000_000) throw Error('logo')
}

// Inspect the declared dimensions before asking the platform to allocate
// a bitmap. The native decoder is still responsible for format validation.
export function checkLogoSize(type: string, buffer: ArrayBuffer) {
  const view = new DataView(buffer)
  const tag = (at: number, length = 4) => String.fromCharCode(...new Uint8Array(buffer, at, length))
  if (
    type === 'image/png' &&
    tag(0, 8) === '\x89PNG\r\n\x1a\n' &&
    view.getUint32(8) === 13 &&
    tag(12) === 'IHDR'
  )
    return limitPixels(view.getUint32(16), view.getUint32(20))
  if (type === 'image/jpeg' && view.getUint16(0) === 0xffd8) {
    // JPEG T.81 B.2.2. Metadata segments use a two-byte inclusive length.
    let at = 2
    while (at < view.byteLength) {
      if (view.getUint8(at++) !== 0xff) break
      while (view.getUint8(at) === 0xff) at++
      const marker = view.getUint8(at++)
      if (marker === 0xda || marker === 0xd9) break
      const size = view.getUint16(at)
      if (size < 2 || at + size > view.byteLength) break
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (size < 8) break
        return limitPixels(view.getUint16(at + 5), view.getUint16(at + 3))
      }
      at += size
    }
  }
  if (type === 'image/webp' && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    // WebP stores the canvas in VP8X, or dimensions in the first VP8/VP8L frame.
    const chunk = tag(12)
    if (chunk === 'VP8X' && view.getUint32(16, true) === 10) {
      const dimension = (at: number) => 1 + view.getUint16(at, true) + 65536 * view.getUint8(at + 2)
      return limitPixels(dimension(24), dimension(27))
    }
    if (chunk === 'VP8L' && view.getUint8(20) === 0x2f) {
      const bits = view.getUint32(21, true)
      return limitPixels(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff))
    }
    if (chunk === 'VP8 ' && tag(23, 3) === '\x9d\x01\x2a')
      return limitPixels(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff)
  }
  throw Error('logo')
}

export async function renderLogo(file: File) {
  if (!file.size || file.size > 4 * 1024 * 1024) throw Error('logo')
  const input = await file.arrayBuffer()
  checkLogoSize(file.type, input)
  const bitmap = await createImageBitmap(new Blob([input], { type: file.type }))
  try {
    const w = bitmap.width,
      h = bitmap.height
    limitPixels(w, h)
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d')
    if (!ctx) throw Error('logo')
    let scale = Math.min(1, 480 / w, 128 / h)
    for (let i = 0; i < 9; i++) {
      canvas.width = Math.max(1, Math.round(w * scale))
      canvas.height = Math.max(1, Math.round(h * scale))
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const normalized = canonicalLogo(canvas.toDataURL('image/png'))
      if (normalized.length <= logoLimit) return normalized
      scale *= 0.76
    }
    throw Error('logo')
  } finally {
    bitmap.close()
  }
}
