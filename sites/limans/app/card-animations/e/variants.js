import { iconSvg, pickIcons } from '../b/icons.js'
import { bottleMasks, bottleShape } from './bottle.js'

const P = 'anim-e-'
const finePointer = () => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

const pct = v => `${(v * 100).toFixed(2)}%`
const hash = str => [...String(str)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const rnd = seed => {
  let s = seed >>> 0 || 1
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}

function el(tag, cls, parent, style = {}, html = '') {
  const n = document.createElement(tag)
  n.className = cls
    .split(' ')
    .map(c => P + c)
    .join(' ')
  for (const [k, v] of Object.entries(style)) {
    n.style.setProperty(k, v)
  }
  if (html) {
    n.innerHTML = html
  }
  if (parent) {
    parent.appendChild(n)
  }
  return n
}

const rgb = hex => {
  const h = hex.slice(1)
  const f = h.length === 3 ? h.replace(/./g, '$&$&') : h
  return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16))
}
const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)]
  return (
    '#' +
    x
      .map((v, i) =>
        Math.round(v + (y[i] - v) * t)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  )
}

// Leaves come first in many flower icons, so they only count when nothing else is there.
const LEAF = ['#5DAE48', '#3E8A3A', '#2F6E2C', '#4E9F3D', '#6DBE45']

// Dominant colour of a note icon: the first fill that is not white, pith or a leaf (strokes only when the icon has no fills).
export function noteColor(name) {
  const svg = iconSvg(name)
  const find = attr =>
    [...svg.matchAll(new RegExp(`${attr}="(#[0-9a-fA-F]{3,6})"`, 'g'))]
      .map(m => m[1].toUpperCase())
      .filter(c => Math.min(...rgb(c)) <= 225)
  const solid = find('fill')
  const pool = solid.length ? solid : find('stroke')
  const c = pool.find(x => !LEAF.includes(x)) || pool[0] || '#E9A23B'
  return Math.min(...rgb(c)) > 190 ? mix(c, '#8C6B2A', 0.45) : c
}

// Shared wiring: one layer over the photo per play, mouse plays on enter, touch on tap.
function wire(card, ctx, play, calm) {
  const host = card.querySelector('.product-card-image')
  const img = host?.querySelector('.product-card-image__picture')
  if (!host || !img) {
    return () => {}
  }
  host.classList.add(P + 'host')
  let layer = null
  let timer = 0
  const stop = () => {
    clearTimeout(timer)
    layer?.remove()
    layer = null
  }
  const run = () => {
    if (layer || !img.complete) {
      return
    }
    // The site's picture has inner padding; the stage covers only the photo itself, or the bottle copy is drawn larger than the original.
    const box = img.getBoundingClientRect()
    const cs = getComputedStyle(img)
    const pad = side => parseFloat(cs[`padding${side}`]) || 0
    const ir = {
      left: box.left + pad('Left'),
      top: box.top + pad('Top'),
      width: box.width - pad('Left') - pad('Right'),
      height: box.height - pad('Top') - pad('Bottom'),
    }
    const hr = host.getBoundingClientRect()
    layer = el('div', 'layer', host, { '--u': `${ir.width / 100}px` })
    const stage = el('div', 'stage', layer, {
      left: `${ir.left - hr.left}px`,
      top: `${ir.top - hr.top}px`,
      width: `${ir.width}px`,
      height: `${ir.height}px`,
    })
    const fx = { img, stage, product: ctx?.product ?? {}, H: (100 * ir.height) / ir.width }
    const total = reduced() ? calm(fx) : play(fx)
    timer = setTimeout(stop, total + 100)
  }
  const onClick = () => !finePointer() && run()
  host.addEventListener('pointerenter', run)
  host.addEventListener('click', onClick)
  return () => {
    stop()
    host.removeEventListener('pointerenter', run)
    host.removeEventListener('click', onClick)
    host.classList.remove(P + 'host')
  }
}

// Rotates a photo-fraction point around a pivot the way a CSS rotate() does, then lifts it by dy.
function turn(pt, pivot, deg, dy, H) {
  const a = (deg * Math.PI) / 180
  const x = (pt.x - pivot.x) * 100
  const y = (pt.y - pivot.y) * H
  return {
    x: pivot.x + (x * Math.cos(a) - y * Math.sin(a)) / 100,
    y: pivot.y + (x * Math.sin(a) + y * Math.cos(a)) / H + dy,
  }
}

function mist(stage, o, { at, puffs = 10, drops = 12, seed = 1, size = 1 }) {
  const r = rnd(seed)
  for (let i = 0; i < puffs; i++) {
    const ang = ((182 + (r() - 0.5) * 24) * Math.PI) / 180
    const dist = 16 + (i / Math.max(1, puffs - 1)) * 30 + r() * 6
    el('div', 'puff', stage, {
      left: pct(o.x),
      top: pct(o.y),
      '--s': ((9 + dist * 0.42) * size).toFixed(1),
      '--dx': (Math.cos(ang) * dist).toFixed(1),
      '--dy': (Math.sin(ang) * dist + 2 + r() * 4).toFixed(1),
      '--sc': (1 + r() * 0.5).toFixed(2),
      '--d': `${at + i * 28 + r() * 50}ms`,
    })
  }
  for (let i = 0; i < drops; i++) {
    const ang = ((184 + (r() - 0.5) * 26) * Math.PI) / 180
    const dist = 26 + r() * 30
    el('div', 'mistdrop', stage, {
      left: pct(o.x),
      top: pct(o.y),
      '--s': (0.9 + r() * 1.1).toFixed(2),
      '--dx': (Math.cos(ang) * dist).toFixed(1),
      '--dy': (Math.sin(ang) * dist + 4 + r() * 8).toFixed(1),
      '--d': `${at + 40 + r() * 160}ms`,
    })
  }
  el('div', 'nozzle', stage, { left: pct(o.x), top: pct(o.y), '--d': `${at}ms` })
}

function photoCopy(img) {
  const clone = img.cloneNode(false)
  clone.removeAttribute('loading')
  clone.removeAttribute('srcset')
  clone.src = img.currentSrc || img.src
  clone.className = P + 'cutimg'
  clone.alt = ''
  clone.style.objectFit = getComputedStyle(img).objectFit
  return clone
}

// Two images swapped at the moment of grabbing; replacing the files and these two constants is all a new pair of pictures needs.
// HAND_HOLD: px, py is the image point put on the bottom left corner of the bottle; gap is the image width the bottle takes inside the grip.
// narrow: the same for thin vials. wrist: the same body point on both images, the open hand is put so that its wrist meets the grip's wrist.
// scale: size of the open hand relative to the hold hand.
const HAND_OPEN = {
  url: new URL('./hand-open.webp', import.meta.url).href,
  w: 600,
  h: 450,
  wrist: [450, 330],
  scale: 1.2,
}
const HAND_HOLD = {
  url: new URL('./hand-hold.webp', import.meta.url).href,
  w: 600,
  h: 600,
  wrist: [430, 430],
  px: 180,
  py: 400,
  gap: 220,
  narrow: { gap: 150, px: 200, py: 470 },
}
// The curled fingers of the grip: the left part of the image is drawn a second time above the bottle, faded out towards the palm.
const HOLD_FINGERS = { fade: 'linear-gradient(to right, #000 31%, transparent 36%)' }

function placeHand(parent, cls, hand, s, H, style = {}) {
  const bw = (s.r - s.l) * 100
  const hold = bw < 20 ? { ...HAND_HOLD, ...HAND_HOLD.narrow } : HAND_HOLD
  const k = bw / hold.gap
  let left = s.l * 100 - hold.px * k
  let top = s.b * H - hold.py * k
  let kk = k
  if (hand !== HAND_HOLD) {
    kk = k * hand.scale
    left += hold.wrist[0] * k - hand.wrist[0] * kk
    top += hold.wrist[1] * k - hand.wrist[1] * kk
  }
  const img = el('img', `handimg ${cls}`, parent, {
    left: `${left.toFixed(2)}%`,
    top: `${((top / H) * 100).toFixed(2)}%`,
    width: `${(hand.w * kk).toFixed(2)}%`,
    ...style,
  })
  img.src = hand.url
  img.alt = ''
}

// Layers: photo, background patch, hand, a cutout of our bottle, then the curled fingers again.
// Whatever of the hand falls on the bottle stays behind it, except the fingers that wrap over its front.
function holdBottle(fx) {
  const s = bottleShape(fx.img, fx.product)
  const { stage, H } = fx
  stage.parentNode.classList.add(P + 'v5')
  const cx = (s.l + s.r) / 2
  const base = s.b - 0.02
  const origin = { 'transform-origin': `${pct(cx)} ${pct(base)}` }
  const masks = bottleMasks(fx.img, s)
  el('div', 'patch patch-masked', stage, { '-webkit-mask-image': masks.patch, 'mask-image': masks.patch })
  const wrap = el('div', 'hand', stage)
  const handLift = el('div', 'lift', wrap, origin)
  placeHand(handLift, 'hand-open', HAND_OPEN, s, H)
  placeHand(handLift, 'hand-hold', HAND_HOLD, s, H)
  el('div', 'floor', stage, { left: pct(cx), top: pct(base), width: pct(s.r - s.l) })
  const lift = el('div', 'lift', stage, origin)
  el('div', 'cut', lift, { '-webkit-mask-image': masks.cut, 'mask-image': masks.cut }).append(photoCopy(fx.img))
  // The front copy sits exactly on the hand behind, so outside the bottle it shows the same pixels and needs no outline mask; an outline mask let the glass edge show through the fingers.
  const over = el('div', 'hand', stage)
  placeHand(el('div', 'lift', over, origin), 'hand-hold', HAND_HOLD, s, H, {
    '-webkit-mask-image': HOLD_FINGERS.fade,
    'mask-image': HOLD_FINGERS.fade,
  })
  const o = turn(s.nozzle, { x: cx, y: base }, -5, -0.05, H)
  mist(stage, o, { at: 2000, puffs: 7, drops: 6, seed: hash(fx.product.sku || 'x'), size: 0.8 })
  return 4000
}

function calmMist(fx) {
  const g = bottleShape(fx.img, fx.product).nozzle
  el('div', 'calm mist-calm', fx.stage, { left: pct(g.x), top: pct(g.y), '--n': 18 })
  return 1400
}

// One note: icon pops in, a blade cuts it, the halves fall apart and a splash in the note colour flies out.
// Every part runs on the same clock (--T, --t0), so a faster cut only changes --T.
function cutNote(stage, { icon, x, y, size, t0, T, seed }) {
  const c = noteColor(icon)
  const k = size / 38
  const r = rnd(seed)
  const box = el('div', 'note', stage, {
    left: `${x}%`,
    top: `${y}%`,
    '--n': size,
    '--c': c,
    '--cl': mix(c, '#ffffff', 0.45),
    '--T': `${T}ms`,
    '--t0': `${t0}ms`,
  })
  const svg = iconSvg(icon)
  el('div', 'glow', box)
  el('div', 'whole', box, {}, svg)
  el('div', 'half half-l', box, {}, svg)
  el('div', 'half half-r', box, {}, svg)
  el('div', 'blot', box)
  for (let i = 0; i < 10; i++) {
    const arm = el('div', 'ray', box, {
      '--a': `${(i * 36 + (r() - 0.5) * 18).toFixed(0)}deg`,
      '--l': (3 + r() * 3).toFixed(1),
    })
    arm.append(el('i', 'ray-i', null, { '--k': k.toFixed(2) }))
  }
  for (let i = 0; i < 24; i++) {
    const ang = ((-170 + r() * 190) * Math.PI) / 180
    const dist = (11 + r() * 17) * k
    el('div', i % 3 ? 'drop' : 'drop drop-light', box, {
      '--s': ((1.3 + r() * 2.2) * Math.max(k, 0.8)).toFixed(2),
      '--dx': (Math.cos(ang) * dist).toFixed(1),
      '--dy': (Math.sin(ang) * dist - 2).toFixed(1),
      '--fy': (4 + r() * 10 * k + Math.sin(ang) * dist * 0.2).toFixed(1),
      '--dl': `${(r() * 0.1 * T).toFixed(0)}ms`,
    })
  }
  el('div', 'slash', box).append(el('i', 'slash-i', null))
}

function cutOne(fx) {
  const [first] = pickIcons(fx.product)
  cutNote(fx.stage, { icon: first.icon, x: 29, y: 50, size: 38, t0: 0, T: 2500, seed: hash(fx.product.sku || 'x') })
  return 2600
}

function calmNote(fx) {
  const [first] = pickIcons(fx.product)
  el('div', 'calm note-calm', fx.stage, { left: '29%', top: '50%', '--n': 30 }, iconSvg(first.icon))
  return 1500
}

const make = (id, title, play, calm, preload = []) => ({
  id,
  title,
  theme: 'cut',
  trigger: 'tap-hover',
  apply: (card, ctx) => {
    preload.forEach(h => {
      new Image().src = h.url
    })
    return wire(card, ctx, play, calm)
  },
})

export const variants = [
  make('e3', 'Нота разрезается', cutOne, calmNote),
  make('e5', 'Рука берёт флакон', holdBottle, calmMist, [HAND_OPEN, HAND_HOLD]),
]

export default variants
