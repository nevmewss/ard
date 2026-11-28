import { variants as b } from '~/card-animations/b/variants.js'
import { variants as c } from '~/card-animations/c/variants.js'
import '~/card-animations/b/variants.css'
import '~/card-animations/c/variants.css'

type Product = { sku: string | number }
type Variant = { id: string; apply: (card: Element, ctx: { product?: Product }) => () => void }

export default defineNuxtPlugin(nuxtApp => {
  const byId = new Map(([...b, ...c] as Variant[]).map(v => [v.id, v]))
  const list = ['c6', 'b7', 'b8'].map(id => byId.get(id)!)
  const products = new Map<string, Product>()
  const done = new WeakSet<Element>()
  let next = 0

  const skuOf = (card: Element) => card.querySelector('.product-card-body__sku')?.textContent?.replace(/\D+/g, '') ?? ''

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
    list[next++ % list.length]!.apply(card, { product: products.get(skuOf(card)) })
    seen.observe(card)
  }

  const scan = () => document.querySelectorAll('.product-card').forEach(attach)

  // Touching cards before hydration makes Vue adopt the injected nodes and breaks the card.
  nuxtApp.hook('app:mounted', () => {
    $fetch<{ products: Product[] }>('/api/catalog')
      .then(d => d.products.forEach(p => products.set(String(p.sku), p)))
      .finally(() => {
        scan()
        new MutationObserver(scan).observe(document.body, { childList: true, subtree: true })
      })
  })
})
