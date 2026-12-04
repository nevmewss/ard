// Run g: shower gel photo animations. The gel is thick and light yellow; the notes of the aroma come from
// the perfume with the same number (ctx.notes), a gel's own description has none.
import { pickIcons, iconSvg } from '../c/icons.js'

const P = 'anim-g-'
const NS = 'http://www.w3.org/2000/svg'
const AREA = '.product-card-image'

// Where our bottle stands on the photo, in percent of the square photo. Photos differ a little, so the
// dark mass on the right (the black 250 ml bottle, or the black pump of the clear 30 ml one) is looked up
// on a small canvas; these are the numbers when that fails.
const LAYOUT = { spout: { x: 73, y: 18 }, gap: 63, floor: 88, box: { left: 66, top: 15, right: 88, bottom: 90 } }
const layoutCache = new Map()

function layoutOf(img) {
  const src = img?.currentSrc || img?.src || ''
  if (layoutCache.has(src)) {
    return layoutCache.get(src)
  }
  let res = LAYOUT
  try {
    if (img.complete && img.naturalWidth) {
      const N = 100
      const c = document.createElement('canvas')
      c.width = c.height = N
      const g = c.getContext('2d', { willReadFrequently: true })
      g.drawImage(img, 0, 0, N, N)
      const d = g.getImageData(0, 0, N, N).data
      const count = new Array(N).fill(0)
      const top = new Array(N).fill(N)
      const bottom = new Array(N).fill(-1)
      for (let y = 3; y < 97; y++) {
        for (let x = 40; x < 99; x++) {
          const i = (y * N + x) * 4
          if ((d[i] + d[i + 1] + d[i + 2]) / 3 < 70) {
            count[x]++
            top[x] = Math.min(top[x], y)
            bottom[x] = Math.max(bottom[x], y)
          }
        }
      }
      // the rightmost run of columns with some height of dark: our bottle or its pump
      let r = 98
      while (r >= 40 && count[r] < 6) {
        r--
      }
      let l = r
      while (l > 40 && count[l - 1] >= 6) {
        l--
      }
      if (r - l >= 6) {
        const cols = count.slice(l, r + 1).map((_, k) => l + k)
        const t = Math.min(...cols.map(x => top[x]))
        const b = Math.max(...cols.map(x => bottom[x]))
        const capLeft = cols.find(x => top[x] <= t + 2) ?? l
        const tall = b - t > 45
        const box = tall
          ? { left: l, top: t, right: r + 1, bottom: b + 1 }
          : { left: l - 5, top: t, right: r + 6, bottom: 92 }
        res = {
          spout: { x: capLeft + 1.5, y: t + 1.5 },
          gap: box.left - 3,
          floor: Math.min(92, box.bottom - 1),
          box,
        }
      }
    }
  } catch {
    /* tainted or unsupported canvas: keep the layout default */
  }
  layoutCache.set(src, res)
  return res
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

let uid = 0

function rng(seedText) {
  let h = 2166136261
  for (const ch of String(seedText)) {
    h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const classes = cls =>
  cls
    .split(' ')
    .filter(Boolean)
    .map(c => P + c)
    .join(' ')

function div(parent, cls, css = {}, html = '') {
  const n = document.createElement('div')
  n.className = classes(cls)
  for (const [k, v] of Object.entries(css)) {
    n.style.setProperty(k, v)
  }
  if (html) {
    n.innerHTML = html
  }
  parent.appendChild(n)
  return n
}

function shape(parent, tag, attrs = {}, cls = '') {
  const n = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) {
    n.setAttribute(k, String(v))
  }
  if (cls) {
    n.setAttribute('class', classes(cls))
  }
  parent.appendChild(n)
  return n
}

// One CSS animation from the keyframes in variants.css; its numbers come in as custom properties.
function anim(node, name, d, dl = 0, ease = 'ease', vars = {}) {
  for (const [k, v] of Object.entries(vars)) {
    node.style.setProperty(k, v)
  }
  node.style.animation = `${P}${name} ${Math.round(d)}ms ${ease} ${Math.round(dl)}ms both`
  return node
}

function canvas(parent) {
  const s = shape(parent, 'svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none' }, 'svg')
  s.setAttribute('aria-hidden', 'true')
  return s
}

// Blurred shapes cut back to a hard edge merge where they touch, so drops and streams read as one thick liquid.
function goo(svg) {
  const id = `${P}goo-${++uid}`
  const defs = shape(svg, 'defs')
  const f = shape(defs, 'filter', { id, x: '-30%', y: '-30%', width: '160%', height: '160%' })
  shape(f, 'feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 1.2 })
  shape(f, 'feColorMatrix', { values: '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8' })
  return shape(svg, 'g', { filter: `url(#${id})` }, 'gel')
}

function makeStage(area) {
  return div(area, 'stage')
}

const layoutIn = area => layoutOf(area.querySelector('.product-card-image__picture'))

function chip(parent, id, size, cls = 'chip') {
  return div(
    parent,
    cls,
    { width: `${size}px`, height: `${size}px`, 'margin-left': `${-size / 2}px`, 'margin-top': `${-size / 2}px` },
    iconSvg(id)
  )
}

const notesOf = ctx => pickIcons(ctx?.notes ?? ctx?.product, 5)
const sizeOf = s => Math.max(26, Math.min(46, s * 0.19))

// Mouse: plays once per pointer entry. Touch/pen: plays on tap, so a scroll that starts on the photo
// does not fire it. A play in progress is never restarted.
function bindTrigger(card, duration, play) {
  const area = card.querySelector(AREA)
  if (!area) {
    return () => {}
  }
  let busy = false,
    timer = 0,
    undo = null,
    lastType = 'mouse'
  const finish = () => {
    clearTimeout(timer)
    undo?.()
    undo = null
    busy = false
  }
  const run = () => {
    if (busy || reducedMotion()) {
      return
    }
    busy = true
    undo = play(area, area.clientWidth || 200)
    timer = setTimeout(finish, duration + 80)
  }
  const onDown = e => {
    lastType = e.pointerType || 'mouse'
  }
  const onEnter = e => {
    if (e.pointerType === 'mouse') {
      run()
    }
  }
  const onClick = () => {
    if (lastType !== 'mouse') {
      run()
    }
  }
  area.addEventListener('pointerdown', onDown, { passive: true })
  area.addEventListener('pointerenter', onEnter)
  area.addEventListener('click', onClick)
  area.classList.add(P + 'area')
  return () => {
    area.removeEventListener('pointerdown', onDown)
    area.removeEventListener('pointerenter', onEnter)
    area.removeEventListener('click', onClick)
    area.classList.remove(P + 'area')
    finish()
  }
}

// Soap bubbles with the notes rise from a point (x, y in percent) and burst near the top.
function bubbles(stage, icons, x, y, s, start, end, rand, spread = 22) {
  const size = sizeOf(s)
  icons.forEach((ic, i) => {
    const dl = start + i * 230
    const life = Math.max(900, end - dl)
    const p = div(stage, 'pt', { left: `${x + (rand() - 0.5) * 8}%`, top: `${y}%` })
    const k = icons.length > 1 ? i / (icons.length - 1) - 0.5 : 0
    anim(p, 'rise', life, dl, 'cubic-bezier(0.3, 0.6, 0.4, 1)', {
      '--tx': `${(k * spread * 2 + (rand() - 0.5) * 6) * (s / 100)}px`,
      '--ty': `${-(0.42 + rand() * 0.2) * s}px`,
    })
    const w = div(p, 'pt')
    anim(w, 'wobble', life / 3, dl, 'ease-in-out', { '--w': `${(rand() < 0.5 ? -1 : 1) * s * 0.025}px` })
    w.style.animationIterationCount = '3'
    w.style.animationDirection = 'alternate'
    chip(w, ic.id, size, 'chip bubble')
  })
}

// g1: a thick drop squeezes out of the cap, slides off it, falls in the gap between the bottles
// on a stretching thread and spreads into a glossy puddle; bubbles with the notes rise from it.
function dispenser(card, ctx) {
  const D = 3400
  const icons = notesOf(ctx).slice(0, 4)
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('g1' + (ctx?.product?.sku ?? ''))
    const { spout: SPOUT, gap: GAP, floor: FLOOR } = layoutIn(area)
    const stage = makeStage(area)
    const svg = canvas(stage)
    const g = goo(svg)
    anim(shape(g, 'circle', { cx: SPOUT.x, cy: SPOUT.y, r: 3 }), 'ooze', 1900, 0, 'ease-out')
    const slide = anim(shape(g, 'g'), 'slide', 450, 450, 'ease-in-out', { '--tx': `${GAP - SPOUT.x}px` })
    const fall = anim(shape(slide, 'g'), 'fall', 650, 900, 'cubic-bezier(0.55, 0, 0.9, 0.6)', {
      '--ty': `${FLOOR - SPOUT.y - 1}px`,
    })
    shape(fall, 'circle', { cx: SPOUT.x, cy: SPOUT.y + 0.6, r: 3.5 })
    anim(
      shape(g, 'rect', { x: GAP - 1.3, y: SPOUT.y + 1, width: 2.6, height: FLOOR - SPOUT.y - 1, rx: 1.3 }, 'top'),
      'thread',
      1100,
      900,
      'linear'
    )
    anim(shape(g, 'ellipse', { cx: GAP, cy: FLOOR, rx: 11, ry: 2.9 }), 'puddle', D - 1450, 1450, 'ease-out')
    anim(shape(svg, 'ellipse', { cx: GAP - 3.5, cy: FLOOR - 1, rx: 4.5, ry: 0.7 }, 'gloss'), 'puddle', D - 1500, 1500)
    bubbles(stage, icons, GAP, FLOOR - 2, s, 1750, D - 100, rand)
    return () => stage.remove()
  })
}

// g2: a light runs over the bottle twice, then a thick stream pours out of the cap in an arc,
// piles up into a swirl in front, and the notes jump out of it.
function pour(card, ctx) {
  const D = 3600
  const icons = notesOf(ctx)
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('g2' + (ctx?.product?.sku ?? ''))
    const { spout: SPOUT, gap: GAP, floor: FLOOR, box: B } = layoutIn(area)
    const stage = makeStage(area)
    const box = div(stage, 'glare-box', {
      left: `${B.left}%`,
      top: `${B.top}%`,
      width: `${B.right - B.left}%`,
      height: `${B.bottom - B.top}%`,
    })
    const band = anim(div(box, 'glare'), 'glare', 700, 0, 'ease-in-out')
    band.style.animationIterationCount = '2'
    const svg = canvas(stage)
    const g = goo(svg)
    const lx = GAP - 4
    const ly = FLOOR - 2
    anim(
      shape(
        g,
        'path',
        {
          d: `M${SPOUT.x} ${SPOUT.y} C ${SPOUT.x - 9} ${SPOUT.y - 7}, ${lx - 1} ${SPOUT.y + 6}, ${lx} ${ly - 3}`,
          pathLength: 100,
        },
        'stream'
      ),
      'stream',
      1500,
      1100,
      'linear'
    )
    const heap = [
      { cy: ly + 1.2, rx: 11, ry: 3.2, dl: 1500 },
      { cy: ly - 1.6, rx: 7.5, ry: 2.8, dl: 1750 },
      { cy: ly - 4, rx: 4, ry: 2.4, dl: 1950 },
    ]
    for (const h of heap) {
      anim(shape(g, 'ellipse', { cx: lx, cy: h.cy, rx: h.rx, ry: h.ry }), 'heap', D - h.dl, h.dl, 'ease-out')
    }
    anim(shape(svg, 'ellipse', { cx: lx - 3, cy: ly - 2, rx: 2.6, ry: 0.6 }, 'gloss'), 'heap', D - 2000, 2000)
    anim(shape(svg, 'ellipse', { cx: lx - 5, cy: ly + 0.6, rx: 4, ry: 0.6 }, 'gloss'), 'heap', D - 1700, 1700)
    const size = sizeOf(s)
    icons.forEach((ic, i) => {
      const a = Math.PI * (1.08 + (i / Math.max(1, icons.length - 1)) * 0.84) + (rand() - 0.5) * 0.2
      const r = s * (0.3 + rand() * 0.1)
      const p = div(stage, 'pt', { left: `${lx}%`, top: `${ly - 3}%` })
      anim(p, 'burst', D - 2150 - i * 60, 2150 + i * 60, 'cubic-bezier(0.2, 0.8, 0.3, 1)', {
        '--tx': `${Math.cos(a) * r}px`,
        '--ty': `${Math.sin(a) * r * 0.9}px`,
      })
      chip(p, ic.id, size)
    })
    return () => stage.remove()
  })
}

// g3: thick gel runs down over the photo like honey, with drips of different length; the notes float in it,
// then the layer sinks a little and melts away.
function honey(card, ctx) {
  const D = 3600
  const icons = notesOf(ctx).slice(0, 4)
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('g3' + (ctx?.product?.sku ?? ''))
    const stage = makeStage(area)
    const sheet = anim(div(stage, 'sheet'), 'sheet', D, 0, 'ease-in-out')
    const svg = canvas(sheet)
    const g = goo(svg)
    const edge = 25
    shape(g, 'rect', { x: -5, y: -5, width: 110, height: edge + 5 })
    // a soft wavy lower edge: round lumps along it melt into the sheet
    for (let x = -2; x <= 102; x += 7) {
      shape(g, 'circle', { cx: x + (rand() - 0.5) * 3, cy: edge - 0.5 + rand() * 1.5, r: 3.2 + rand() * 2 })
    }
    const drips = 8
    const glossy = []
    for (let i = 0; i < drips; i++) {
      const x = 5 + (i / (drips - 1)) * 90 + (rand() - 0.5) * 5
      const w = 3.6 + rand() * 3.6
      const len = 12 + rand() * 26
      const dl = 400 + rand() * 600
      const d = D - dl
      const drip = anim(shape(g, 'g', {}, 'top'), 'drip', d, dl, 'cubic-bezier(0.45, 0, 0.55, 1)')
      shape(drip, 'rect', { x: x - w / 2, y: edge - 2, width: w, height: len, rx: w / 2 })
      shape(drip, 'circle', { cx: x, cy: edge - 2 + len - w * 0.15, r: w * 0.7 })
      if (w > 5) {
        glossy.push({ x, w, len, dl, d })
      }
    }
    // highlights ride on the sheet and on the wide drips, outside the blur so they stay crisp
    shape(svg, 'rect', { x: 0, y: 4, width: 100, height: 1.3, rx: 0.65 }, 'gloss')
    shape(svg, 'rect', { x: 6, y: 8, width: 30, height: 0.8, rx: 0.4 }, 'gloss')
    for (const h of glossy) {
      const line = anim(shape(svg, 'g', {}, 'top'), 'drip', h.d, h.dl, 'cubic-bezier(0.45, 0, 0.55, 1)')
      shape(
        line,
        'rect',
        { x: h.x - h.w * 0.28, y: edge, width: h.w * 0.18, height: h.len * 0.7, rx: h.w * 0.09 },
        'gloss'
      )
    }
    const size = sizeOf(s)
    icons.forEach((ic, i) => {
      const x = 14 + (i / Math.max(1, icons.length - 1)) * 72
      const p = div(sheet, 'pt', { left: `${x}%`, top: `${12 + (i % 2) * 5}%` })
      anim(p, 'float', D - 500, 400 + i * 120, 'ease-in-out', { '--w': `${s * 0.02}px` })
      chip(p, ic.id, size, 'chip inside')
    })
    return () => stage.remove()
  })
}

// g4: gel curls into a swirl at the bottom, whips into foam, and soap bubbles with the notes inside fly up and burst.
function foam(card, ctx) {
  const D = 3800
  const icons = notesOf(ctx).slice(0, 4)
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('g4' + (ctx?.product?.sku ?? ''))
    const stage = makeStage(area)
    const svg = canvas(stage)
    const cx = 50
    const cy = 80
    const swirl = []
    for (let t = 0; t <= 1.0001; t += 0.025) {
      const a = t * Math.PI * 4.4
      const r = 2 + t * 22
      swirl.push(`${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r * 0.34).toFixed(2)}`)
    }
    const g = goo(svg)
    anim(shape(g, 'path', { d: `M${swirl.join(' L')}`, pathLength: 100 }, 'swirl'), 'swirl', D, 0, 'linear')
    const suds = shape(svg, 'g', {}, 'suds')
    for (let i = 0; i < 30; i++) {
      const a = rand() * Math.PI * 2
      const k = Math.sqrt(rand())
      const x = cx + Math.cos(a) * k * 26
      const y = cy + Math.sin(a) * k * 8
      const r = 2 + rand() * 3
      const dl = 600 + rand() * 800
      anim(shape(suds, 'circle', { cx: x, cy: y, r }), 'suds', D - dl, dl, 'cubic-bezier(0.2, 0.9, 0.3, 1.3)')
    }
    bubbles(stage, icons, cx, cy - 4, s, 1300, D - 150, rand, 26)
    return () => stage.remove()
  })
}

const T = 'tap-hover'
export const variants = [
  { id: 'g1', title: 'Г1 Дозатор: капля, лужица, пузыри', theme: 'gel', trigger: T, apply: dispenser },
  { id: 'g2', title: 'Г2 Блик и струя геля', theme: 'gel', trigger: T, apply: pour },
  { id: 'g3', title: 'Г3 Медовая волна', theme: 'gel', trigger: T, apply: honey },
  { id: 'g4', title: 'Г4 Пена и мыльные пузыри', theme: 'gel', trigger: T, apply: foam },
]
