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
export function download(blob: Blob, extension: string) {
  const a = document.createElement('a')
  a.download = brand.export + '-' + crypto.randomUUID() + '.' + extension
  a.href = url(blob)
  a.click()
  setTimeout(() => release(a.href), 3000)
}
