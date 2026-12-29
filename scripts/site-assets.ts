import { mkdirSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

export const iconSizes = [16, 32, 48, 64, 96]
export const sections = ['', 'guide/', 'about/']
export const pages = [...sections, ...sections.map((page) => 'sv/' + page)]

export function alternates(base: string, page: string) {
  return [
    ['en', base + page],
    ['sv', base + 'sv/' + page],
    ['x-default', base + page],
  ]
}

function icons(svg: string) {
  const png = (width: number) => new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng()
  const images = iconSizes.map(png)
  // Windows ICO directory followed by one complete PNG per size.
  const header = Buffer.alloc(6 + images.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  images.forEach((image, i) => {
    const entry = 6 + 16 * i
    header[entry] = header[entry + 1] = iconSizes[i]
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(image.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += image.length
  })
  writeFileSync('site/generated/favicon.ico', Buffer.concat([header, ...images]))
  writeFileSync('site/generated/favicon-96.png', png(96))
  writeFileSync('site/generated/favicon.svg', svg)
  writeFileSync('touch.png', png(180))
}

export function siteAssets(base: string, icon: string) {
  mkdirSync('site/generated', { recursive: true })
  icons(icon)
  const entries = pages.map((path) => {
    const links = alternates(base, path.replace(/^sv\//, '')).map(
      ([lang, url]) => '    <xhtml:link rel="alternate" hreflang="' + lang + '" href="' + url + '" />',
    )
    return ['  <url>', '    <loc>' + base + path + '</loc>', ...links, '  </url>'].join('\n')
  })
  writeFileSync(
    'site/generated/sitemap.xml',
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      ...entries,
      '</urlset>',
      '',
    ].join('\n'),
  )
  writeFileSync('site/generated/robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + base + 'sitemap.xml\n')
}
