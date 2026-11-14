import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const root = join(import.meta.dirname, '..')
const layerDir = join(root, 'packages', 'storefront')
const seamNames = ['Header', 'Intro', 'Game', 'SocialProof', 'CardBadge', 'CardExtra', 'BottomMenu']
const seams = seamNames.map(name => join('app', 'components', 'brand', `${name}.vue`))
const allowedFiles = new Set([...seams, join('app', 'app.config.ts')])
const pathCheckedDirs = ['app', 'server']
const typeMaps = ['components.d.ts', join('types', 'imports.d.ts')]
const typeMapEntry = /const (\w+): typeof import\((['"])(.+?)\2\)/g

const isAllowed = path => allowedFiles.has(path)
const isInside = (path, dir) => !relative(dir, path).startsWith('..')

function namesDefinedIn(projectDir) {
  const names = new Map()
  for (const typeMap of typeMaps) {
    const file = join(projectDir, '.nuxt', typeMap)
    if (!existsSync(file)) {
      throw new Error(`${relative(root, file)} is missing, run pnpm install so nuxt prepare generates it`)
    }
    const entries = [...readFileSync(file, 'utf8').matchAll(typeMapEntry)]
    if (!entries.length) {
      throw new Error(`${relative(root, file)} has no entries this check can read, the Nuxt format may have changed`)
    }
    for (const [, name, , importPath] of entries) {
      const source = resolve(dirname(file), importPath)
      if (!name.startsWith('Lazy') && isInside(source, projectDir)) {
        names.set(name, relative(projectDir, source))
      }
    }
  }
  return names
}

function* files(dir, base = dir) {
  if (!existsSync(dir)) {
    return
  }
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      yield* files(path, base)
    } else {
      yield relative(base, path)
    }
  }
}

const layerNames = namesDefinedIn(layerDir)
const sites = readdirSync(join(root, 'sites'), { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)

const findings = []
for (const site of sites) {
  const siteDir = join(root, 'sites', site)
  for (const [name, path] of namesDefinedIn(siteDir)) {
    if (layerNames.has(name) && !isAllowed(path)) {
      findings.push(`${site}: ${name} in ${path} overrides ${layerNames.get(name)} of the shared layer`)
    }
  }
  for (const dir of pathCheckedDirs) {
    for (const file of files(join(siteDir, dir), siteDir)) {
      if (!isAllowed(file) && existsSync(join(layerDir, file))) {
        findings.push(`${site}: ${file} overrides the shared layer file with the same path`)
      }
    }
  }
}

const unique = [...new Set(findings)]
if (unique.length) {
  console.error(`Sites override more than the seams ${seamNames.join(', ')}:`)
  for (const finding of unique) {
    console.error(`  ${finding}`)
  }
  process.exit(1)
}
console.log(`Sites override only the seams ${seamNames.join(', ')}. Sites checked: ${sites.join(', ')}`)
