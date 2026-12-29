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

export async function renderLogo(file: File) {
  if (!file.size || file.size > 4 * 1024 * 1024) throw Error('logo')
  const head = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  if (!(
    (file.type === 'image/png' && head.startsWith('\x89PNG\r\n\x1a\n')) ||
    (file.type === 'image/jpeg' && head.startsWith('\xff\xd8\xff')) ||
    (file.type === 'image/webp' && head.startsWith('RIFF') && head.endsWith('WEBP'))
  ))
    throw Error('logo')
  const bitmap = await createImageBitmap(file)
  try {
    const w = bitmap.width,
      h = bitmap.height
    if (!w || !h || w * h > 16000000) throw Error('logo')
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
