// Run g: shower gel photo animations. The gel is thick, glossy and light yellow; the notes of the aroma come
// from the perfume with the same number (ctx.notes), a gel's own description has none.
import { pickIcons, iconSvg } from '../c/icons.js'

const P = 'anim-g-'
const NS = 'http://www.w3.org/2000/svg'
const AREA = '.product-card-image'
const PIC = '.product-card-image__picture'

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// Where our bottle stands, in percent of the square photo. 'cap' - the black 250 ml bottle with a flip cap,
// 'pump' - the clear 30 ml bottle with a black pump and a black label. The defaults are the medians over
// all 294 gel photos (04.12); measure() finds the bottle on each photo.
const DEFAULTS = {
  cap: { spout: { x: 70.5, y: 12.5 }, floor: 88, box: { left: 64, top: 11, right: 85, bottom: 89 } },
  pump: { spout: { x: 69.5, y: 15.5 }, floor: 92, box: { left: 64, top: 14, right: 83, bottom: 93 } },
}

// d: the pixels of a 100x100 copy of the photo, stride 4 (canvas RGBA).
function measure(d, stride, kind) {
  const N = 100
  const lum = (x, y) => {
    const i = (y * N + x) * stride
    return (d[i] + d[i + 1] + d[i + 2]) / 3
  }
  const count = new Array(N).fill(0)
  const top = new Array(N).fill(N)
  const bottom = new Array(N).fill(-1)
  for (let y = 3; y < 97; y++) {
    for (let x = 30; x < 99; x++) {
      if (lum(x, y) < 70) {
        count[x]++
        top[x] = Math.min(top[x], y)
        bottom[x] = Math.max(bottom[x], y)
      }
    }
  }
  // runs of columns with some height of dark and a bottle's width that start in the upper part of the photo;
  // our bottle (or its pump and label) stands to the right of the perfume: the rightmost run at least half
  // as tall as the tallest one, so a dark perfume does not win and a low fruit on the right does not either
  const runs = []
  for (let x = 30; x < 99; x++) {
    if (count[x] < 6 || (x > 30 && count[x - 1] >= 6)) {
      continue
    }
    let end = x
    while (end < 98 && count[end + 1] >= 6) {
      end++
    }
    const run = count.slice(x, end + 1)
    const height = run.reduce((sum, c) => sum + c, 0) / run.length
    if (run.length >= 12 && run.length <= 32 && Math.min(...top.slice(x, end + 1)) <= 35) {
      runs.push({ l: x, r: end, height })
    }
  }
  const tallest = Math.max(0, ...runs.map(run => run.height))
  const best = runs.filter(run => run.height >= tallest * 0.5).pop()
  if (!best) {
    return null
  }
  const { l, r } = best
  const cols = []
  for (let x = l; x <= r; x++) {
    cols.push(x)
  }
  const t = Math.min(...cols.map(x => top[x]))
  let b = Math.max(...cols.map(x => bottom[x]))
  if (kind === 'pump') {
    // under the black label the clear bottle goes on with yellow gel: follow it down to the table
    const mid = cols.slice(2, -2)
    for (let y = b + 1; y < 98; y++) {
      if (mid.filter(x => lum(x, y) < 236).length < mid.length * 0.4) {
        break
      }
      b = y
    }
  }
  if (t > 35 || b - t < 40) {
    return null
  }
  const capLeft = cols.find(x => top[x] <= t + 2) ?? l
  return {
    spout: { x: capLeft + 1.5, y: t + 1.5 },
    floor: Math.min(94, b),
    box: { left: l, top: t, right: r + 1, bottom: b + 1 },
  }
}

const layoutCache = new Map()
function layoutOf(img, kind) {
  const key = `${kind} ${img?.currentSrc || img?.src || ''}`
  if (layoutCache.has(key)) {
    return layoutCache.get(key)
  }
  let found = null
  try {
    if (img.complete && img.naturalWidth) {
      const c = document.createElement('canvas')
      c.width = c.height = 100
      const g = c.getContext('2d', { willReadFrequently: true })
      g.fillStyle = '#fff'
      g.fillRect(0, 0, 100, 100)
      g.drawImage(img, 0, 0, 100, 100)
      found = measure(g.getImageData(0, 0, 100, 100).data, 4, kind)
    }
  } catch {
    /* tainted or unsupported canvas: keep the defaults */
  }
  const res = { kind, ...(found ?? DEFAULTS[kind]) }
  layoutCache.set(key, res)
  return res
}

const kindOf = ctx => (ctx?.product?.section === 'gel30' ? 'pump' : 'cap')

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

// A thick liquid: blurred shapes cut back to a hard edge merge where they touch (drops, threads, streams
// read as one body), a darker rim gives it depth and a light from the upper left puts a wet shine on
// every bulge. Shapes inside take their colour from the group.
function liquid(svg, cls = 'gel', rim = '#c8921a') {
  const id = `${P}liquid-${++uid}`
  const defs = shape(svg, 'defs')
  const f = shape(defs, 'filter', {
    id,
    x: '-30%',
    y: '-30%',
    width: '160%',
    height: '160%',
    'color-interpolation-filters': 'sRGB',
  })
  shape(f, 'feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 1.2, result: 'blur' })
  shape(f, 'feColorMatrix', { in: 'blur', values: '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8', result: 'goo' })
  shape(f, 'feMorphology', { in: 'goo', operator: 'erode', radius: 0.55, result: 'inner' })
  shape(f, 'feComposite', { in: 'goo', in2: 'inner', operator: 'out', result: 'edge' })
  shape(f, 'feFlood', { 'flood-color': rim, 'flood-opacity': 0.6, result: 'rimColour' })
  shape(f, 'feComposite', { in: 'rimColour', in2: 'edge', operator: 'in', result: 'rim' })
  shape(f, 'feGaussianBlur', { in: 'goo', stdDeviation: 1.1, result: 'height' })
  const light = shape(f, 'feSpecularLighting', {
    in: 'height',
    surfaceScale: 3,
    specularConstant: 1,
    specularExponent: 24,
    'lighting-color': '#fff',
    result: 'light',
  })
  shape(light, 'feDistantLight', { azimuth: 225, elevation: 50 })
  shape(f, 'feComposite', { in: 'light', in2: 'goo', operator: 'in', result: 'shine' })
  const merge = shape(f, 'feMerge')
  for (const name of ['goo', 'rim', 'shine']) {
    shape(merge, 'feMergeNode', { in: name })
  }
  return shape(svg, 'g', { filter: `url(#${id})` }, cls)
}

function makeStage(area, D) {
  // every variant fades out as a whole at its end, so no part is left hanging when the stage goes
  return anim(div(area, 'stage'), 'out', 380, D - 400, 'ease-in')
}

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

// A stroke drawn along a path as gel runs along it, with a fatter drop at its front.
// pathLength 100: the dash of the body grows from 0 to 100, the 4-long dash of the head rides on its end.
function run(group, d, width, dur, dl, ease, name = 'run') {
  anim(shape(group, 'path', { d, pathLength: 100, 'stroke-width': width }, 'line body'), name, dur, dl, ease)
  anim(
    shape(group, 'path', { d, pathLength: 100, 'stroke-width': width * 1.5 }, 'line head'),
    name + '-head',
    dur,
    dl,
    ease
  )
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

// g1, 250 ml: the gel swells over the rim of the cap, runs down the side of the bottle to the table and
// spreads into a puddle at its foot. 30 ml: the pump pushes out a drop that sags on a thread and falls.
// Soap bubbles with the notes rise from the puddle.
function dispenser(card, ctx) {
  const D = 3800
  const icons = notesOf(ctx).slice(0, 4)
  const kind = kindOf(ctx)
  return bindTrigger(card, D, (area, s) => {
    const L = layoutOf(area.querySelector(PIC), kind)
    const { x: sx, y: sy } = L.spout
    const rand = rng('g1' + (ctx?.product?.sku ?? ''))
    const stage = makeStage(area, D)
    const svg = canvas(stage)
    const g = liquid(svg)
    let px
    if (kind === 'cap') {
      // over the cap's left corner, down its side, out over the shoulder and down the body, close to its edge
      const capSide = sx - 1.8
      const side = L.box.left + 1.4
      const d = `M ${sx} ${sy - 0.6} Q ${capSide} ${sy - 0.9} ${capSide} ${sy + 2.5} L ${capSide} ${sy + 7} Q ${capSide} ${sy + 10.5} ${side} ${sy + 12.5} L ${side} ${L.floor - 1.5}`
      anim(shape(g, 'circle', { cx: sx + 0.4, cy: sy - 0.4, r: 2.6 }), 'swell', D - 300, 0, 'ease-out')
      run(g, d, 2.4, 1700, 350, 'cubic-bezier(0.5, 0.05, 0.75, 0.85)')
      px = side + 1.5
    } else {
      // the nozzle of the pump points left: a drop is pushed out sideways, sags on a thread and drops
      const nx = sx - 2
      const ny = sy + 2
      px = L.box.left - 3
      anim(shape(g, 'circle', { cx: nx, cy: ny, r: 2.6 }), 'ooze', 2000, 0, 'ease-out')
      const slide = anim(shape(g, 'g'), 'slide', 500, 450, 'ease-in-out', { '--tx': `${px - nx}px` })
      const fall = anim(shape(slide, 'g'), 'fall', 700, 950, 'cubic-bezier(0.55, 0, 0.9, 0.6)', {
        '--ty': `${L.floor - ny - 1}px`,
      })
      shape(fall, 'circle', { cx: nx, cy: ny + 0.6, r: 3.3 })
      anim(
        shape(g, 'rect', { x: px - 1.2, y: ny + 1, width: 2.4, height: L.floor - ny - 1, rx: 1.2 }, 'top'),
        'thread',
        1150,
        950,
        'linear'
      )
    }
    anim(
      shape(g, 'ellipse', { cx: px, cy: L.floor, rx: 10, ry: 2.6 }),
      'puddle',
      800,
      kind === 'cap' ? 1900 : 1550,
      'ease-out'
    )
    bubbles(stage, icons, px, L.floor - 2, s, kind === 'cap' ? 2250 : 1900, D - 300, rand)
    return () => stage.remove()
  })
}

// g2: a light runs over the bottle twice, then a thick stream pours out of the cap in an arc, splashes
// where it lands and piles up into a swirl at the foot of the bottle; the notes jump out of the swirl.
function pour(card, ctx) {
  const D = 3800
  const icons = notesOf(ctx)
  const kind = kindOf(ctx)
  return bindTrigger(card, D, (area, s) => {
    const L = layoutOf(area.querySelector(PIC), kind)
    const B = L.box
    const { x: sx, y: sy } = L.spout
    const rand = rng('g2' + (ctx?.product?.sku ?? ''))
    const stage = makeStage(area, D)
    const box = div(stage, 'glare-box', {
      left: `${B.left}%`,
      top: `${B.top}%`,
      width: `${B.right - B.left}%`,
      height: `${B.bottom - B.top}%`,
    })
    const band = anim(div(box, 'glare'), 'glare', 700, 0, 'ease-in-out')
    band.style.animationIterationCount = '2'
    const svg = canvas(stage)
    const g = liquid(svg)
    const lx = B.left - 8
    const ly = L.floor - 1
    const d = `M ${sx} ${sy} C ${sx - 8} ${sy - 6}, ${lx + 2} ${sy + 4}, ${lx} ${ly - 2}`
    run(g, d, 3, 1700, 900, 'cubic-bezier(0.4, 0, 0.6, 1)', 'pour')
    // a soft round mound, not flat rings: the lumps melt into one body
    const heap = [
      { cy: ly, rx: 9, ry: 3.4, dl: 1450 },
      { cy: ly - 2.8, rx: 6.4, ry: 3.4, dl: 1650 },
      { cy: ly - 5.4, rx: 3.6, ry: 3, dl: 1850 },
    ]
    for (const h of heap) {
      anim(shape(g, 'ellipse', { cx: lx, cy: h.cy, rx: h.rx, ry: h.ry }), 'heap', 700, h.dl, 'ease-out')
    }
    const drops = shape(svg, 'g', {}, 'gel')
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (1.1 + (i / 5) * 0.8)
      anim(
        shape(drops, 'circle', { cx: lx, cy: ly - 1, r: 0.8 + rand() * 0.6 }),
        'splash',
        650,
        1450 + rand() * 120,
        'ease-out',
        {
          '--tx': `${Math.cos(a) * (5 + rand() * 4)}px`,
          '--ty': `${Math.sin(a) * (4 + rand() * 4)}px`,
        }
      )
    }
    const size = sizeOf(s)
    icons.forEach((ic, i) => {
      const a = Math.PI * (1.08 + (i / Math.max(1, icons.length - 1)) * 0.84) + (rand() - 0.5) * 0.2
      const r = s * (0.3 + rand() * 0.1)
      const p = div(stage, 'pt', { left: `${lx}%`, top: `${ly - 4}%` })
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
  const D = 3800
  const icons = notesOf(ctx).slice(0, 4)
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('g3' + (ctx?.product?.sku ?? ''))
    const stage = makeStage(area, D)
    const sheet = anim(div(stage, 'sheet'), 'sheet', D, 0, 'ease-in-out')
    const svg = canvas(sheet)
    const g = liquid(svg)
    const edge = 25
    shape(g, 'rect', { x: -5, y: -8, width: 110, height: edge + 8 })
    // a soft wavy lower edge: round lumps along it melt into the sheet
    for (let x = -2; x <= 102; x += 7) {
      shape(g, 'circle', { cx: x + (rand() - 0.5) * 3, cy: edge - 0.5 + rand() * 1.5, r: 3.2 + rand() * 2 })
    }
    const drips = 8
    for (let i = 0; i < drips; i++) {
      const x = 5 + (i / (drips - 1)) * 90 + (rand() - 0.5) * 5
      const w = 3.6 + rand() * 3.6
      const len = 12 + rand() * 26
      const dl = 400 + rand() * 600
      const drip = anim(shape(g, 'g', {}, 'top'), 'drip', D - dl, dl, 'cubic-bezier(0.45, 0, 0.55, 1)')
      shape(drip, 'rect', { x: x - w / 2, y: edge - 2, width: w, height: len, rx: w / 2 })
      shape(drip, 'circle', { cx: x, cy: edge - 2 + len - w * 0.15, r: w * 0.7 })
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
  const D = 3900
  const icons = notesOf(ctx).slice(0, 4)
  const kind = kindOf(ctx)
  return bindTrigger(card, D, (area, s) => {
    const L = layoutOf(area.querySelector(PIC), kind)
    const rand = rng('g4' + (ctx?.product?.sku ?? ''))
    const stage = makeStage(area, D)
    const svg = canvas(stage)
    // at the foot of the bottle, on its left where the photo has room
    const cx = Math.max(24, L.box.left - 6)
    const cy = L.floor - 4
    const swirl = []
    for (let t = 0; t <= 1.0001; t += 0.025) {
      const a = t * Math.PI * 4.4
      const r = 1.5 + t * 13
      swirl.push(`${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r * 0.36).toFixed(2)}`)
    }
    const g = liquid(svg)
    anim(
      shape(g, 'path', { d: `M${swirl.join(' L')}`, pathLength: 100, 'stroke-width': 3.6 }, 'line body'),
      'swirl',
      1100,
      0,
      'ease-out'
    )
    // the foam: many small soap bubbles of different size, each on its own, heaped over the swirl
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2
      const k = Math.sqrt(rand())
      const size = s * (0.035 + rand() * 0.06)
      const p = div(stage, 'pt', { left: `${cx + Math.cos(a) * k * 17}%`, top: `${cy - 2 + Math.sin(a) * k * 6}%` })
      anim(
        div(p, 'chip bubble froth', {
          width: `${size}px`,
          height: `${size}px`,
          'margin-left': `${-size / 2}px`,
          'margin-top': `${-size / 2}px`,
        }),
        'suds',
        650,
        700 + rand() * 900,
        'cubic-bezier(0.2, 0.9, 0.3, 1.3)'
      )
    }
    bubbles(stage, icons, cx, cy - 6, s, 1400, D - 300, rand, 24)
    return () => stage.remove()
  })
}

const T = 'tap-hover'
export const variants = [
  { id: 'g1', title: 'Г1 Перелив через край / капля из дозатора', theme: 'gel', trigger: T, apply: dispenser },
  { id: 'g2', title: 'Г2 Блик и струя геля', theme: 'gel', trigger: T, apply: pour },
  { id: 'g3', title: 'Г3 Медовая волна', theme: 'gel', trigger: T, apply: honey },
  { id: 'g4', title: 'Г4 Пена и мыльные пузыри', theme: 'gel', trigger: T, apply: foam },
]
