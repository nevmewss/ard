import { pickIcons, iconSvg } from './icons.js'

const P = 'anim-c-'
const PIC = '.product-card-image__picture'
const AREA = '.product-card-image'

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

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

function el(parent, cls, css = {}, html = '') {
  const n = document.createElement('div')
  n.className = cls
    .split(' ')
    .map(c => P + c)
    .join(' ')
  for (const [k, v] of Object.entries(css)) {
    n.style.setProperty(k, v)
  }
  if (html) {
    n.innerHTML = html
  }
  parent.appendChild(n)
  return n
}

function makeStage(area, before = false) {
  const pic = area.querySelector(PIC)
  const s = document.createElement('div')
  s.className = P + 'stage' + (before ? ' ' + P + 'stage--under' : '')
  area.insertBefore(s, before ? pic : pic ? pic.nextSibling : null)
  return s
}

// Photos share one layout: our bottle on the right, its black sprayer near (72%, 15%).
// The canvas pass only refines that point; same-origin JPGs, so the canvas is not tainted.
const nozzleCache = new Map()
function findNozzle(img) {
  const src = img?.currentSrc || img?.src || ''
  if (nozzleCache.has(src)) {
    return nozzleCache.get(src)
  }
  let res = { x: 0.72, y: 0.17 }
  try {
    if (img.complete && img.naturalWidth) {
      const N = 100
      const c = document.createElement('canvas')
      c.width = c.height = N
      const g = c.getContext('2d', { willReadFrequently: true })
      g.drawImage(img, 0, 0, N, N)
      const x0 = 56,
        y0 = 3,
        w = 34,
        h = 36
      const d = g.getImageData(x0, y0, w, h).data
      let top = -1,
        sx = 0,
        n = 0
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4
          if ((d[i] + d[i + 1] + d[i + 2]) / 3 < 80) {
            if (top < 0) {
              top = y
            }
            if (y <= top + 3) {
              sx += x
              n++
            }
          }
        }
        if (top >= 0 && y > top + 3) {
          break
        }
      }
      if (top >= 0 && n) {
        const nx = (x0 + sx / n) / N,
          ny = (y0 + top) / N + 0.025
        if (Math.abs(nx - 0.72) < 0.14 && ny < 0.36) {
          res = { x: nx, y: ny }
        }
      }
    }
  } catch {
    /* tainted or unsupported canvas: keep the layout default */
  }
  nozzleCache.set(src, res)
  return res
}

// Mouse: plays once per pointer entry. Touch/pen: plays on tap (click), so a scroll that
// starts on the photo does not fire it. A play in progress is never restarted.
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

function imgAnim(area, cls, vars = {}) {
  const img = area.querySelector(PIC)
  if (!img) {
    return () => {}
  }
  for (const [k, v] of Object.entries(vars)) {
    img.style.setProperty(k, v)
  }
  img.classList.add(P + cls)
  return () => {
    img.classList.remove(P + cls)
    for (const k of Object.keys(vars)) {
      img.style.removeProperty(k)
    }
  }
}

const px = v => `${v.toFixed(1)}px`
const ms = v => `${Math.round(v)}ms`
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// Soft tinted puffs: white mist is invisible on the near-white photo background.
function mist(
  stage,
  s,
  origin,
  rand,
  { count = 10, delay = 0, life = 1500, angle = 195, spread = 26, reach = 0.4 } = {}
) {
  for (let i = 0; i < count; i++) {
    const a = ((angle + (rand() * 2 - 1) * spread) * Math.PI) / 180
    const dist = s * reach * (0.45 + rand() * 0.55)
    const size = s * (spread < 10 ? 0.08 + rand() * 0.06 : 0.15 + rand() * 0.2)
    el(stage, 'puff', {
      left: `${origin.x * 100}%`,
      top: `${origin.y * 100}%`,
      width: px(size),
      height: px(size),
      'margin-left': px(-size / 2),
      'margin-top': px(-size / 2),
      '--dx': px(Math.cos(a) * dist),
      '--dy': px(Math.sin(a) * dist + s * 0.05 * rand()),
      '--sc': (1.3 + rand() * 0.8).toFixed(2),
      '--d': ms(life * (0.75 + rand() * 0.25)),
      '--dl': ms(delay + i * 22),
    })
  }
  for (let i = 0; i < Math.round(count * 1.4); i++) {
    const a = ((angle + (rand() * 2 - 1) * spread * 0.8) * Math.PI) / 180
    const dist = s * reach * (0.7 + rand() * 0.7)
    const size = clamp(s * (0.012 + rand() * 0.012), 1.6, 4.5)
    el(stage, 'mote', {
      left: `${origin.x * 100}%`,
      top: `${origin.y * 100}%`,
      width: px(size),
      height: px(size),
      'margin-left': px(-size / 2),
      'margin-top': px(-size / 2),
      '--dx': px(Math.cos(a) * dist),
      '--dy': px(Math.sin(a) * dist + s * 0.04),
      '--d': ms(life * 0.55 + rand() * 250),
      '--dl': ms(delay + 30 + rand() * 160),
    })
  }
}

function chip(parent, id, size, extraCls = '') {
  return el(
    parent,
    'chip' + (extraCls ? ' ' + extraCls : ''),
    { width: px(size), height: px(size), 'margin-left': px(-size / 2), 'margin-top': px(-size / 2) },
    iconSvg(id)
  )
}

const GROUP_TINT = {
  квіткові: '#fbdbe8',
  фруктові: '#ffe2c8',
  "дерев'яні": '#eadbc6',
  східні: '#f8e1b8',
  фужерні: '#dcebd2',
  мускусні: '#e6def4',
  пряні: '#f5dac2',
  гурманські: '#f4e1c8',
  цитрусові: '#fdf0b8',
  шипрові: '#dfe8d0',
  водяні: '#d3e6f7',
  солодкі: '#fbdbe6',
  зелені: '#d9eccf',
  шкіряні: '#eadac8',
}
const tintFor = product => {
  for (const g of product?.aromaGroups || []) {
    const t = GROUP_TINT[g.toLowerCase().replace(/[’ʼ]/g, "'")]
    if (t) {
      return t
    }
  }
  return '#efe8dd'
}

// c1: the photo swings around the base of our bottle, damped like a pendulum.
function sway(card) {
  const D = 1600
  return bindTrigger(card, D, area => imgAnim(area, 'sway', { '--d': ms(D) }))
}

// c2: a turn "in the hand" (3D rotateY) with a light glint running across the glass.
function turn(card) {
  const D = 1800
  return bindTrigger(card, D, (area, s) => {
    const stage = makeStage(area)
    el(stage, 'glint', { '--d': ms(D * 0.62), '--dl': ms(D * 0.3) })
    const undo = imgAnim(area, 'turn', { '--d': ms(D), '--persp': px(s * 2.2) })
    return () => {
      undo()
      stage.remove()
    }
  })
}

// c3: one puff from the sprayer, a tinted cloud that drifts left and melts.
function puff(card, ctx) {
  const D = 1800
  const rand0 = ctx?.product?.sku ?? card.dataset.sku ?? ''
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('c3' + rand0)
    const stage = makeStage(area)
    const o = findNozzle(area.querySelector(PIC))
    el(stage, 'flash', {
      left: `${o.x * 100}%`,
      top: `${o.y * 100}%`,
      width: px(s * 0.1),
      height: px(s * 0.1),
      'margin-left': px(-s * 0.05),
      'margin-top': px(-s * 0.05),
      '--d': ms(500),
    })
    mist(stage, s, o, rand, { count: 5, life: 700, reach: 0.3, angle: 186, spread: 6 })
    mist(stage, s, o, rand, { count: 9, delay: 120, life: D - 200, reach: 0.44, angle: 184, spread: 22 })
    const undo = imgAnim(area, 'press', { '--d': ms(380) })
    return () => {
      undo()
      stage.remove()
    }
  })
}

// c4: a fan of droplets flies out of the sprayer along arcs and falls, with a few sparkles.
function droplets(card, ctx) {
  const D = 1500
  const seed = ctx?.product?.sku ?? ''
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('c4' + seed)
    const stage = makeStage(area)
    const o = findNozzle(area.querySelector(PIC))
    const at = { left: `${o.x * 100}%`, top: `${o.y * 100}%` }
    for (let i = 0; i < 16; i++) {
      const left = rand() < 0.85
      const dx = (left ? -1 : 1) * s * (left ? 0.16 + rand() * 0.4 : 0.05 + rand() * 0.1)
      const size = clamp(s * (0.022 + rand() * 0.022), 4, 10)
      const dl = rand() * D * 0.2
      const life = (D - dl) * (0.7 + rand() * 0.3)
      const x = el(stage, 'pt', { ...at })
      const mx = el(x, 'layer dropx', { '--dx': px(dx), '--d': ms(life), '--dl': ms(dl) })
      const my = el(mx, 'layer dropy', {
        '--up': px(-s * (0.015 + rand() * 0.05)),
        '--down': px(s * (0.22 + rand() * 0.35)),
        '--d': ms(life),
        '--dl': ms(dl),
      })
      el(
        my,
        'drop',
        {
          width: px(size),
          height: px(size * 1.3),
          'margin-left': px(-size / 2),
          'margin-top': px(-size * 0.65),
          '--d': ms(life),
          '--dl': ms(dl),
        },
        '<svg viewBox="0 0 10 13"><path d="M5 .6C6.6 3.4 9.2 5.8 9.2 8.4A4.2 4.2 0 0 1 .8 8.4C.8 5.8 3.4 3.4 5 .6z"/><ellipse cx="3.6" cy="8.2" rx="1" ry="1.7" fill="#fff" opacity=".8"/></svg>'
      )
    }
    for (let i = 0; i < 5; i++) {
      const a = ((160 + rand() * 80) * Math.PI) / 180
      const r = s * (0.06 + rand() * 0.1)
      const size = clamp(s * 0.06, 9, 18)
      el(
        stage,
        'spark',
        {
          ...at,
          width: px(size),
          height: px(size),
          'margin-left': px(-size / 2),
          'margin-top': px(-size / 2),
          '--dx': px(Math.cos(a) * r),
          '--dy': px(Math.sin(a) * r),
          '--d': ms(700 + rand() * 300),
          '--dl': ms(80 + i * 60),
        },
        '<svg viewBox="0 0 24 24"><path d="M12 1c.9 6.6 4.4 10.1 11 11-6.6.9-10.1 4.4-11 11-.9-6.6-4.4-10.1-11-11 6.6-.9 10.1-4.4 11-11z"/></svg>'
      )
    }
    const undo = imgAnim(area, 'press', { '--d': ms(380) })
    return () => {
      undo()
      stage.remove()
    }
  })
}

// c5: this product's notes rise like bubbles from the bottom of the photo.
function bubbles(card, ctx) {
  const D = 2300
  const icons = pickIcons(ctx?.product, 5)
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('c5' + (ctx?.product?.sku ?? ''))
    const stage = makeStage(area)
    const size = clamp(s * 0.17, 28, 46)
    const n = icons.length
    icons.forEach((ic, i) => {
      const slot = (i + 0.5) / n
      const x = 0.12 + slot * 0.76 + (rand() - 0.5) * 0.06
      const life = D - 450 + rand() * 200
      const dl = Math.min(D - life, [0, 2, 4, 1, 3][i] * 110)
      const p = el(stage, 'pt', { left: `${x * 100}%`, top: '100%' })
      const rise = el(p, 'layer rise', {
        '--rise': px(-s * (0.62 + rand() * 0.22) - size / 2),
        '--d': ms(life),
        '--dl': ms(dl),
      })
      const wob = el(rise, 'layer wobble', {
        '--w': px(s * (0.025 + rand() * 0.02) * (rand() < 0.5 ? -1 : 1)),
        '--d': ms(life / 2),
        '--dl': ms(dl),
      })
      chip(wob, ic.id, size, 'pop').style.cssText += `;--d:${ms(life)};--dl:${ms(dl)}`
    })
    return () => stage.remove()
  })
}

// c6: the notes fill the background behind the bottles. The photo is multiplied over a layer
// placed under it, so its white backdrop takes the colour while the bottles stay on top.
function backdrop(card, ctx) {
  const D = 2500
  const icons = pickIcons(ctx?.product, 5)
  const tint = tintFor(ctx?.product)
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('c6' + (ctx?.product?.sku ?? ''))
    const stage = makeStage(area, true)
    el(stage, 'tint', { background: `radial-gradient(circle at 62% 45%, #fff 0%, ${tint} 75%)`, '--d': ms(D) })
    const cols = 5,
      rows = 5,
      cell = 1 / cols
    let k = 0
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c + 0.5 + (r % 2 ? 0.25 : -0.25) + (rand() - 0.5) * 0.3) * cell
        const y = (r + 0.5 + (rand() - 0.5) * 0.3) * cell
        const size = s * (0.11 + rand() * 0.05)
        const dist = Math.hypot(x - 0.62, y - 0.45)
        const p = el(stage, 'pt', { left: `${x * 100}%`, top: `${y * 100}%` })
        const tilt = el(p, 'layer', { transform: `rotate(${Math.round((rand() - 0.5) * 50)}deg)` })
        el(
          tilt,
          'bgicon',
          {
            width: px(size),
            height: px(size),
            'margin-left': px(-size / 2),
            'margin-top': px(-size / 2),
            '--d': ms(D - dist * 500),
            '--dl': ms(dist * 500),
          },
          iconSvg(icons[k++ % icons.length].id)
        )
      }
    }
    area.classList.add(P + 'iso')
    const undo = imgAnim(area, 'multiply', { '--d': ms(D) })
    return () => {
      undo()
      area.classList.remove(P + 'iso')
      stage.remove()
    }
  })
}

// c7: the notes fly out and circle around our bottle on a tilted ellipse, front ones larger.
function orbit(card, ctx) {
  const D = 2400
  const SWEEP = 230
  const icons = pickIcons(ctx?.product, 5)
  return bindTrigger(card, D, (area, s) => {
    const stage = makeStage(area)
    const k = 0.42
    const plane = el(stage, 'plane', { left: '63%', top: '50%', transform: `scaleY(${k})` })
    const size = clamp(s * 0.16, 26, 44)
    const R = s * 0.3
    const period = (D * 360) / SWEEP
    icons.forEach((ic, i) => {
      const a0 = (360 / icons.length) * i + 20
      const arm = el(plane, 'layer arm', {
        '--a0': `${a0}deg`,
        '--a1': `${a0 + SWEEP * 0.25}deg`,
        '--a2': `${a0 + SWEEP}deg`,
        '--r': px(R),
        '--ik': (1 / k).toFixed(3),
        '--d': ms(D),
      })
      const depth = el(arm, 'layer depth', { '--d': ms(period), '--dl': ms(-((a0 % 360) / 360) * period) })
      chip(depth, ic.id, size, 'fade').style.cssText += `;--d:${ms(D)}`
    })
    return () => stage.remove()
  })
}

// c8: the client's full idea - the bottle tilts, gives a puff, and its notes come out of the cloud.
function combo(card, ctx) {
  const D = 2500
  const icons = pickIcons(ctx?.product, 4)
  return bindTrigger(card, D, (area, s) => {
    const rand = rng('c8' + (ctx?.product?.sku ?? ''))
    const stage = makeStage(area)
    const n0 = findNozzle(area.querySelector(PIC))
    // Nozzle position at the deepest point of the tilt: rotate(-6deg) scale(1.05) about (72%, 96%).
    const th = (-6 * Math.PI) / 180,
      sc = 1.05,
      ox = 0.72,
      oy = 0.96
    const dx = n0.x - ox,
      dy = n0.y - oy
    const o = {
      x: ox + sc * (dx * Math.cos(th) - dy * Math.sin(th)),
      y: oy + sc * (dx * Math.sin(th) + dy * Math.cos(th)),
    }
    mist(stage, s, o, rand, { count: 9, delay: 380, life: 1500, reach: 0.4, angle: 192 })
    const size = clamp(s * 0.15, 26, 42)
    // The notes leave the cloud and settle in a zigzag in the open space left of our bottle.
    const n = icons.length
    icons.forEach((ic, i) => {
      const f = n > 1 ? i / (n - 1) : 0.5
      const tx = 0.52 - f * 0.38 + (rand() - 0.5) * 0.03
      const ty = (i % 2 ? 0.47 : 0.27) + (rand() - 0.5) * 0.03
      const p = el(stage, 'pt', { left: `${o.x * 100}%`, top: `${o.y * 100}%` })
      const fly = el(p, 'layer fly', {
        '--dx': px((tx - o.x) * s),
        '--dy': px((ty - o.y) * s),
        '--up': px(-s * (0.04 + rand() * 0.04)),
        '--d': ms(D - 650 - i * 90),
        '--dl': ms(560 + i * 90),
      })
      chip(fly, ic.id, size, 'pop').style.cssText += `;--d:${ms(D - 650 - i * 90)};--dl:${ms(560 + i * 90)}`
    })
    const undo = imgAnim(area, 'tilt', { '--d': ms(D) })
    return () => {
      undo()
      stage.remove()
    }
  })
}

const T = 'tap-hover'
export const variants = [
  { id: 'c1', title: 'Флакон покачивается', theme: 'motion', trigger: T, apply: sway },
  { id: 'c2', title: 'Поворот с бликом', theme: 'motion', trigger: T, apply: turn },
  { id: 'c3', title: 'Облачко спрея', theme: 'spray', trigger: T, apply: puff },
  { id: 'c4', title: 'Брызги капель', theme: 'spray', trigger: T, apply: droplets },
  { id: 'c5', title: 'Ноты всплывают', theme: 'notes', trigger: T, apply: bubbles },
  { id: 'c6', title: 'Фон из нот аромата', theme: 'notes', trigger: T, apply: backdrop },
  { id: 'c7', title: 'Ноты кружат вокруг', theme: 'notes', trigger: T, apply: orbit },
  { id: 'c8', title: 'Наклон, пшик и ноты', theme: 'combo', trigger: T, apply: combo },
]
