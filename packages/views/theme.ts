import type { Theme } from '../contracts/model.ts'
export const standardTheme: Theme = {
  accent: '#a9c5ff',
  background: '#101419',
  title: '',
  logo: null,
  plate: false,
}
function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}
function mix(a: string, b: string, f: number) {
  const end = rgb(b)
  return (
    '#' +
    rgb(a)
      .map((v, i) =>
        Math.round(v + (end[i] - v) * f)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
function luminance(color: string) {
  const [r, g, b] = rgb(color).map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
const ink = (bg: string) => (luminance(bg) > 0.179 ? '#000000' : '#ffffff')
export function readable(preferred: string, bg: string) {
  const target = ink(bg)
  for (let n = 0; n < 40; n++) {
    const c = mix(preferred, target, n / 40)
    if (contrast(c, bg) >= 4.5) return c
  }
  return target
}
export function themeStyle(theme?: Theme) {
  if (!theme) return undefined
  const bg = theme.background,
    strong = ink(bg)
  const light = strong === '#000000'
  const text = readable(light ? '#152025' : '#f5f7fb', bg)
  const surface = mix(bg, light ? '#ffffff' : '#000000', 0.17)
  const danger = readable(light ? '#a82d22' : '#ff846e', bg)
  const accent = readable(theme.accent, bg)
  return {
    '--board': bg,
    '--text': text,
    '--light': readable(mix(text, bg, 0.27), bg),
    '--line': mix(bg, strong, 0.2),
    '--panel': surface,
    '--hover': mix(bg, strong, 0.12),
    '--patrol': accent,
    '--incident': danger,
    '--severity-text': ink(danger),
    '--recovered': readable(light ? '#00635d' : '#6bdfcc', bg),
    '--positive': readable(light ? '#006348' : '#73e5bb', bg),
    '--warning': readable(light ? '#765000' : '#ffd590', bg),
  }
}
