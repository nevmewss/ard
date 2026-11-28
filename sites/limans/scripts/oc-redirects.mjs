// The TSV is the OpenCart export of limans.shop: product_id, status, comma-separated category ids, no header.
import { readFileSync, writeFileSync } from 'node:fs'

// in the priority order: a product goes to the first of these categories it is in
const CATEGORIES = [
  [66, '/catalog/women'],
  [67, '/catalog/men'],
  [68, '/catalog/unisex'],
  [78, '/catalog/sets'],
  [76, '/catalog/mini10'],
  [69, '/catalog/mini'],
  [79, '/collection/unusual'],
  [75, '/collection/spring-summer'],
  [71, '/collection/autumn-winter'],
  [73, '/collection/fresh'],
  [72, '/collection/sweet'],
  [74, '/collection/trail'],
]

const [input] = process.argv.slice(2)
if (!input) {
  console.error('usage: node sites/limans/scripts/oc-redirects.mjs <oc-products.tsv>')
  process.exit(1)
}

const products = {}
for (const line of readFileSync(input, 'utf8').split('\n')) {
  const [id, , categories = ''] = line.split('\t')
  if (!id) {
    continue
  }
  const own = new Set(categories.split(',').map(Number))
  const first = CATEGORIES.find(([category]) => own.has(category))
  if (first) {
    products[id] = first[0]
  }
}

const output = new URL('../server/oc-redirects.json', import.meta.url)
writeFileSync(output, JSON.stringify({ categories: Object.fromEntries(CATEGORIES), products }) + '\n')
console.log(`${Object.keys(products).length} products -> ${output.pathname}`)
