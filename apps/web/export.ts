import font from '../../packages/views/fonts/Lato-Regular.ttf?inline'
import { svgReport, type Evidence } from '../../packages/views/evidence.ts'
import { brand } from '../../brand.ts'
const urls = new Set<string>()
export const revoke = () => {
  for (const u of urls) URL.revokeObjectURL(u)
  urls.clear()
}
export function url(blob: Blob) {
  const u = URL.createObjectURL(blob)
  urls.add(u)
  return u
}
export function release(u: string) {
  URL.revokeObjectURL(u)
  urls.delete(u)
}
export function preview(e: Evidence) {
  return new Blob([svgReport(e, font)], { type: 'image/svg+xml' })
}
export async function raster(e: Evidence) {
  const u = url(preview(e))
  try {
    const image = new Image()
    image.src = u
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 900
    const context = canvas.getContext('2d')
    if (!context) throw Error('canvas')
    context.drawImage(image, 0, 0)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('image'))), 'image/png'),
    )
  } finally {
    release(u)
  }
}
export function download(blob: Blob, extension: string) {
  const a = document.createElement('a')
  a.download = brand.export + '-' + crypto.randomUUID() + '.' + extension
  a.href = url(blob)
  a.click()
  setTimeout(() => release(a.href), 3000)
}
