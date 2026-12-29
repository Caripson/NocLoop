import font from '../../packages/views/fonts/Lato-Regular.ttf?inline'
import { svgReport, type Evidence } from '../../packages/views/evidence.ts'
import { url, release } from './files.ts'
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
