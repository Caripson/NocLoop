import { canonicalLogo, logoLimit } from '../../packages/contracts/logo.ts'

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
