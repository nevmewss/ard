import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'

const root = join(import.meta.dirname, '..')
const sharedAreas = ['packages', 'apps']
const skippedDirs = new Set(['node_modules', '.nuxt', '.output', '.data', 'dist', 'coverage'])
const textExtensions = new Set(['.ts', '.vue', '.js', '.mjs', '.json', '.css', '.html', '.md', '.yaml', '.yml'])

const sites = readdirSync(join(root, 'sites'), { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
const sitePatterns = sites.map(site => ({ site, pattern: new RegExp(`\\b${site}\\b`, 'i') }))

function* textFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skippedDirs.has(entry.name)) {
      continue
    }
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      yield* textFiles(path)
    } else if (textExtensions.has(extname(entry.name))) {
      yield path
    }
  }
}

const findings = []
for (const area of sharedAreas) {
  const dir = join(root, area)
  if (!existsSync(dir)) {
    continue
  }
  for (const file of textFiles(dir)) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, index) => {
        for (const { site, pattern } of sitePatterns) {
          if (pattern.test(line)) {
            findings.push(`${relative(root, file)}:${index + 1} mentions "${site}"`)
          }
        }
      })
  }
}

if (findings.length) {
  console.error(`Site names found in ${sharedAreas.join(' and ')}:`)
  for (const finding of findings) {
    console.error(`  ${finding}`)
  }
  process.exit(1)
}
console.log(`No site names in ${sharedAreas.join(' and ')}. Sites checked: ${sites.join(', ')}`)
