import { variants as e } from '~/card-animations/e/variants.js'
import '~/card-animations/e/variants.css'

type Product = { sku: string | number }
type Variant = { id: string; apply: (card: Element, ctx: { product?: Product }) => () => void }

export default defineNuxtPlugin(() => {
  const byId = new Map((e as Variant[]).map(v => [v.id, v]))
  const list = ['e5', 'e3'].map(id => byId.get(id)!)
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

  // app:mounted fires before the page finishes hydrating, and touching cards then breaks them in Safari.
  onNuxtReady(() => {
    $fetch<{ products: Product[] }>('/api/catalog')
      .then(d => d.products.forEach(p => products.set(String(p.sku), p)))
      .finally(() => {
        scan()
        new MutationObserver(scan).observe(document.body, { childList: true, subtree: true })
      })
  })
})
