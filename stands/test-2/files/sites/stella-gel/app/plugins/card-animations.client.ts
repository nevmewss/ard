import { variants as b } from '~/card-animations/b/variants.js'
import { variants as c } from '~/card-animations/c/variants.js'
import { variants as g } from '~/card-animations/g/variants.js'
import { parseNotes } from '~/card-animations/c/icons.js'
import '~/card-animations/b/variants.css'
import '~/card-animations/c/variants.css'
import '~/card-animations/g/variants.css'

type Product = { sku: string | number; descriptionHtml?: string }
type Ctx = { product?: Product; notes?: Product }
type Variant = { id: string; title: string; apply: (card: Element, ctx: Ctx) => () => void }

// Stand only: every gel card says which variant it plays, so the owner can name the one he wants.
const LABELS = true

export default defineNuxtPlugin(nuxtApp => {
  const byId = new Map(([...b, ...c] as Variant[]).map(v => [v.id, v]))
  const perfume = ['c6', 'b7', 'b8'].map(id => byId.get(id)!)
  const gel = g as Variant[]
  const products = new Map<string, Product>()
  // A gel's description has no notes: they come from the perfume with the same number, G144 - 0144.
  const notes = new Map<string, Product>()
  const done = new WeakSet<Element>()
  let nextPerfume = 0
  let nextGel = 0

  const number = (sku: string) => sku.replace(/^G/i, '').replace(/^0+/, '')
  const skuOf = (card: Element) =>
    card.querySelector('.product-card-body__sku')?.textContent?.split(':').pop()?.trim() ?? ''

  const shown = new WeakSet<Element>()
  const play = (card: Element) => {
    const area = card.querySelector('.product-card-image')
    const img = area?.querySelector<HTMLImageElement>('.product-card-image__picture')
    if (!area) {
      return
    }
    const fire = () => {
      if (shown.has(card)) {
        area.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
      }
    }
    if (img && !img.complete) {
      img.addEventListener('load', fire, { once: true })
    } else {
      fire()
    }
  }
  const waiting = new Map<Element, ReturnType<typeof setTimeout>>()
  const seen = new IntersectionObserver(
    entries =>
      entries.forEach(({ target, isIntersecting, intersectionRatio }) => {
        if (!isIntersecting) {
          shown.delete(target)
        }
        if (intersectionRatio < 0.5) {
          clearTimeout(waiting.get(target))
          waiting.delete(target)
        } else if (!shown.has(target) && !waiting.has(target)) {
          // Cards that only fly past during a fast scroll should stay still.
          waiting.set(
            target,
            setTimeout(() => {
              waiting.delete(target)
              shown.add(target)
              play(target)
            }, 250)
          )
        }
      }),
    { threshold: [0, 0.5] }
  )

  const attach = (card: Element) => {
    if (done.has(card)) {
      return
    }
    done.add(card)
    const sku = skuOf(card)
    const product = products.get(sku)
    if (/^G/i.test(sku)) {
      const variant = gel[nextGel++ % gel.length]!
      variant.apply(card, { product, notes: notes.get(number(sku)) })
      if (LABELS) {
        const label = document.createElement('span')
        label.className = 'anim-g-label'
        label.textContent = variant.title.split(' ')[0]!
        card.querySelector('.product-card-image')?.appendChild(label)
      }
    } else {
      perfume[nextPerfume++ % perfume.length]!.apply(card, { product })
    }
    seen.observe(card)
  }

  const scan = () => document.querySelectorAll('.product-card').forEach(attach)

  // Touching cards before hydration makes Vue adopt the injected nodes and breaks the card.
  nuxtApp.hook('app:mounted', () => {
    $fetch<{ products: Product[] }>('/api/catalog')
      .then(d =>
        d.products.forEach(p => {
          const sku = String(p.sku)
          products.set(sku, p)
          if (!/^G/i.test(sku) && !notes.has(number(sku)) && parseNotes(p.descriptionHtml).length) {
            notes.set(number(sku), p)
          }
        })
      )
      .finally(() => {
        scan()
        new MutationObserver(scan).observe(document.body, { childList: true, subtree: true })
      })
  })
})
