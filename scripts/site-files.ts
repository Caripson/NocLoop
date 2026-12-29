import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

// Keep this build receipt outside the site. A file dropped into dist by hand
// after the build must never become part of a Pages package by accident.
const receipt = 'artifacts/.pages-sha256'

function inventory(root: string) {
  if (!lstatSync(root).isDirectory()) throw Error('Missing built site')
  const paths = readdirSync(root, { recursive: true, withFileTypes: true })
    .flatMap((entry) => {
      if (entry.isDirectory()) return []
      if (!entry.isFile()) throw Error('Only regular files can enter the site archive')
      return [relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')]
    })
    .sort()
  if (!paths.includes('index.html') || !paths.includes('app/index.html')) throw Error('Incomplete site')
  const digest = createHash('sha256')
  for (const path of paths) {
    digest.update(JSON.stringify(path))
    digest.update(
      createHash('sha256')
        .update(readFileSync(join(root, path)))
        .digest(),
    )
  }
  return { paths, sha256: digest.digest('hex') + '\n' }
}

export function recordSite(root = 'dist', target = receipt) {
  writeFileSync(target, inventory(root).sha256)
}

export function checkedSiteFiles(root = 'dist', source = receipt) {
  const site = inventory(root)
  if (site.sha256 !== readFileSync(source, 'utf8')) {
    throw Error('The site changed after the build. Inspect dist and rebuild before packaging.')
  }
  return site.paths
}
