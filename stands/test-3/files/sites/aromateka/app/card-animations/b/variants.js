import { iconSvg, iconLabel, pickIcons } from './icons.js'

const P = 'anim-b-'

const volumeOf = product => {
  const p = product || {}
  return Number(p.volumeMl) || Number((String(p.title || '').match(/(\d+)\s*мл/i) || [])[1]) || 100
}

// Photos differ in layout (vials stand in different places, some 100 ml photos are collages), so our bottle is found
// on each photo: a vial by its black label over pale liquid under a gold sprayer, a 100 ml bottle by its label.
function findVial(img) {
  const N = 200
  const c = document.createElement('canvas')
  c.width = N
  c.height = N
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, N, N)
  const d = g.getImageData(0, 0, N, N).data
  const at = (x, y) => (y * N + x) * 4
  const dark = (x, y) => {
    const k = at(x, y)
    const hi = Math.max(d[k], d[k + 1], d[k + 2])
    return 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2] < 70 && hi - Math.min(d[k], d[k + 1], d[k + 2]) < 45
  }
  const bg = (x, y) => {
    if (x < 0 || x >= N || y < 0 || y >= N) {
      return true
    }
    const k = at(x, y)
    const lo = Math.min(d[k], d[k + 1], d[k + 2])
    return lo > 226 && Math.max(d[k], d[k + 1], d[k + 2]) - lo < 16
  }
  const Y0 = Math.round(N * 0.25)
  const Y1 = Math.round(N * 0.75)
  const X0 = Math.round(N * 0.3)
  const X1 = Math.round(N * 0.97)
  const col = []
  for (let x = X0; x < X1; x++) {
    let n = 0
    for (let y = Y0; y < Y1; y++) {
      if (dark(x, y)) {
        n++
      }
    }
    col[x] = n
  }
  const runs = []
  let start = -1
  for (let x = X0; x <= X1; x++) {
    const on = x < X1 && col[x] >= N * 0.04
    if (on && start < 0) {
      start = x
    }
    if (!on && start >= 0) {
      runs.push([start, x - 1])
      start = -1
    }
  }
  const objectWidth = (y, cx) => {
    let a = cx
    let b = cx
    while (a > 0 && !(bg(a - 1, y) && bg(a - 2, y))) {
      a--
    }
    while (b < N - 1 && !(bg(b + 1, y) && bg(b + 2, y))) {
      b++
    }
    return b - a + 1
  }
  const best = []
  for (let [lx0, lx1] of runs) {
    let lw = lx1 - lx0 + 1
    if (lw < N * 0.012 || lw > N * 0.13) {
      continue
    }
    let cx = Math.round((lx0 + lx1) / 2)
    let ly0 = -1
    let ly1 = -1
    let s0 = -1
    for (let y = Math.round(N * 0.15); y <= Math.round(N * 0.85) + 1; y++) {
      let n = 0
      if (y <= Math.round(N * 0.85)) {
        for (let x = lx0; x <= lx1; x++) {
          if (dark(x, y)) {
            n++
          }
        }
      }
      if (n >= lw * 0.5) {
        if (s0 < 0) {
          s0 = y
        }
      } else if (s0 >= 0) {
        if (y - s0 > ly1 - ly0) {
          ly0 = s0
          ly1 = y - 1
        }
        s0 = -1
      }
    }
    if (ly0 < 0 || ly1 - ly0 < N * 0.05) {
      continue
    }
    let cut0 = -1
    let cut1 = -1
    let c0 = -1
    for (let x = lx0; x <= lx1 + 1; x++) {
      let n = 0
      if (x <= lx1) {
        for (let y = ly0; y <= ly1; y++) {
          if (dark(x, y)) {
            n++
          }
        }
      }
      if (n >= (ly1 - ly0 + 1) * 0.6) {
        if (c0 < 0) {
          c0 = x
        }
      } else if (c0 >= 0) {
        if (x - c0 > cut1 - cut0) {
          cut0 = c0
          cut1 = x - 1
        }
        c0 = -1
      }
    }
    if (cut0 < 0 || cut1 - cut0 + 1 < N * 0.012) {
      continue
    }
    lx0 = cut0
    lx1 = cut1
    lw = lx1 - lx0 + 1
    cx = Math.round((lx0 + lx1) / 2)
    const solid = y => [-1, 0, 1].some(o => !bg(cx + o, y))
    let top = ly0
    let gap = 0
    while (top > 1 && gap < 3) {
      top--
      gap = solid(top) ? 0 : gap + 1
    }
    top += gap
    let bot = ly1
    gap = 0
    while (bot < N - 2 && gap < 3) {
      bot++
      gap = solid(bot) ? 0 : gap + 1
    }
    bot -= gap
    if (ly0 - top < N * 0.06 || bot - ly1 < N * 0.04 || bot - top < N * 0.3) {
      continue
    }
    const widths = []
    for (let y = top + 2; y < ly0; y += 2) {
      widths.push(objectWidth(y, cx))
    }
    const narrow = widths.sort((p, q) => p - q)[widths.length >> 1] <= Math.max(lw * 2.6, N * 0.09)
    if (!narrow || ly0 - top < N * 0.15 || ly0 - top > N * 0.42) {
      continue
    }
    let liquid = 0
    let all = 0
    for (let y = ly1 + 2; y < bot - 1; y++) {
      for (let x = lx0; x <= lx1; x++) {
        const k = at(x, y)
        all++
        if (d[k] > 165 && d[k + 1] > 135 && d[k] - d[k + 2] > 22) {
          liquid++
        }
      }
    }
    if (!all || liquid / all < 0.3) {
      continue
    }
    let gold = 0
    let cells = 0
    const hw = Math.max(2, Math.round(lw / 3))
    for (let y = top; y < top + (ly0 - top) * 0.4; y++) {
      for (let x = cx - hw; x <= cx + hw; x++) {
        const k = at(x, y)
        cells++
        if (d[k] > 130 && d[k + 1] > 75 && d[k] - d[k + 2] > 50) {
          gold++
        }
      }
    }
    if (gold / cells < 0.12) {
      continue
    }
    best.push({ lx0, lx1, ly0, ly1, cx, top, bot, score: liquid / all + 2 * (gold / cells) })
  }
  if (!best.length) {
    return null
  }
  const { lx0, lx1, ly0, ly1, cx, top, bot } = best.sort((p, q) => q.score - p.score)[0]
  const edge = (y, from, step, limit) => {
    let x = from
    let run = 0
    while (x !== limit && run < 2) {
      x += step
      run = bg(x, y) ? run + 1 : 0
    }
    return x - step * run
  }
  const lefts = []
  const rights = []
  const reach = Math.round(N * 0.025)
  for (let y = ly0 + 1; y <= ly1 - 1; y += 2) {
    lefts.push(edge(y, lx0, -1, Math.max(0, lx0 - reach)))
    rights.push(edge(y, lx1, 1, Math.min(N - 1, lx1 + reach)))
  }
  const med = a => a.sort((p, q) => p - q)[a.length >> 1]
  const vx0 = med(lefts)
  const vx1 = med(rights)
  const headY = Math.round(top + (ly0 - top) * 0.15)
  const nx = edge(headY, cx, -1, Math.max(0, vx0 - 4))
  const pad = N * 0.012
  let r = 0
  let gr = 0
  let b = 0
  let n = 0
  for (let y = top; y < bot; y += 3) {
    for (const x of [Math.round(vx0 - pad - N * 0.02), Math.round(vx1 + pad + N * 0.02)]) {
      if (x >= 0 && x < N && bg(x, y)) {
        const k = at(x, y)
        r += d[k]
        gr += d[k + 1]
        b += d[k + 2]
        n++
      }
    }
  }
  return {
    nozzle: { x: (nx + 0.5) / N, y: (headY + 0.5) / N },
    bottle: {
      l: (vx0 - pad) / N,
      t: Math.max(0, (top - pad) / N),
      r: (vx1 + 1 + pad) / N,
      b: Math.min(0.99, (bot + 1 + pad) / N),
    },
    bg: n ? `rgb(${Math.round(r / n)},${Math.round(gr / n)},${Math.round(b / n)})` : '#fdfdfd',
  }
}

// The 100 ml bottle and its label as they stand on the standard photo, in fractions of the photo.
const GEOMETRY = {
  100: {
    nozzle: { x: 0.668, y: 0.163 },
    bottle: { l: 0.545, t: 0.1, r: 0.905, b: 0.93 },
    label: { cx: 0.735, w: 0.19, t: 0.425 },
  },
}

function findBottle100(img) {
  const N = 200
  const c = document.createElement('canvas')
  c.width = N
  c.height = N
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, N, N)
  const d = g.getImageData(0, 0, N, N).data
  const dark = (x, y) => {
    const k = (y * N + x) * 4
    return d[k] + d[k + 1] + d[k + 2] < 120
  }
  const Y0 = Math.round(N * 0.25)
  const Y1 = Math.round(N * 0.85)
  const col = []
  for (let x = 0; x < N; x++) {
    let n = 0
    for (let y = Y0; y < Y1; y++) {
      if (dark(x, y)) {
        n++
      }
    }
    col[x] = n
  }
  let best = null
  let s0 = -1
  for (let x = 0; x <= N; x++) {
    const on = x < N && col[x] >= N * 0.12
    if (on && s0 < 0) {
      s0 = x
    }
    if (!on && s0 >= 0) {
      const lx0 = s0
      const lx1 = x - 1
      const lw = lx1 - lx0 + 1
      s0 = -1
      if (lw < N * 0.1 || lw > N * 0.3) {
        continue
      }
      let ly0 = -1
      let ly1 = -1
      for (let y = Y0 - 10; y < Math.min(N, Y1 + 10); y++) {
        let n = 0
        for (let xx = lx0; xx <= lx1; xx++) {
          if (dark(xx, y)) {
            n++
          }
        }
        if (n >= lw * 0.7) {
          if (ly0 < 0) {
            ly0 = y
          }
          ly1 = y
        }
      }
      if (ly0 < 0) {
        continue
      }
      const lh = ly1 - ly0 + 1
      if (lh / lw < 0.9 || lh / lw > 1.8) {
        continue
      }
      const cx = Math.round((lx0 + lx1) / 2)
      let spray = 0
      for (let y = Math.max(0, ly0 - Math.round(lh * 1.4)); y < ly0 - Math.round(lh * 0.35); y++) {
        if (dark(cx, y)) {
          spray++
        }
      }
      if (spray < lh * 0.2) {
        continue
      }
      if (!best || lx0 > best.lx0) {
        best = { lx0, lx1, ly0, ly1, lw, lh }
      }
    }
  }
  if (!best) {
    return null
  }
  const T = GEOMETRY[100]
  const k = best.lw / N / T.label.w
  const dx = (best.lx0 + best.lx1 + 1) / 2 / N
  const dy = best.ly0 / N
  const map = (x, y) => ({ x: dx + (x - T.label.cx) * k, y: dy + (y - T.label.t) * k })
  const a = map(T.bottle.l, T.bottle.t)
  const z = map(T.bottle.r, T.bottle.b)
  return {
    nozzle: map(T.nozzle.x, T.nozzle.y),
    bottle: { l: a.x, t: Math.max(0, a.y), r: z.x, b: Math.min(0.99, z.y) },
    bg: '#fdfdfd',
  }
}

const located = new Map()

function locate(img, product) {
  const ml = volumeOf(product)
  const key = `${ml}|${img.currentSrc || img.src}`
  if (!located.has(key)) {
    let found
    try {
      found = ml >= 100 ? findBottle100(img) : findVial(img)
    } catch {
      found = null
    }
    located.set(key, found)
  }
  return located.get(key)
}

const rnd = seed => {
  let s = seed >>> 0 || 1
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}

const hash = str => [...String(str)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

const div = (cls, style = {}, html = '') => {
  const el = document.createElement('div')
  el.className = cls
    .split(' ')
    .map(c => P + c)
    .join(' ')
  for (const [k, v] of Object.entries(style)) {
    el.style.setProperty(k, v)
  }
  if (html) {
    el.innerHTML = html
  }
  return el
}

const pct = v => `${(v * 100).toFixed(2)}%`

const chip = (icon, extra = '') => div(`chip ${extra}`.trim(), {}, iconSvg(icon))

const label = text => {
  const t = String(text || '').trim()
  return t ? t[0].toUpperCase() + t.slice(1) : ''
}

// A copy of the photo clipped to our bottle, so the bottle alone can move; a soft patch of background hides the original under it.
function bottleCutout(fx, cls, gloss = false) {
  const { area, img, geo } = fx
  const b = geo.bottle
  const ir = img.getBoundingClientRect()
  const ar = area.getBoundingClientRect()
  const box = { left: ir.left - ar.left, top: ir.top - ar.top, width: ir.width, height: ir.height }
  const rect = el =>
    Object.assign(el.style, {
      left: pct(b.l),
      top: pct(b.t),
      width: pct(b.r - b.l),
      height: pct(b.b - b.t),
    })
  const px = el =>
    Object.assign(el.style, {
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    })
  const base = div('cutbox')
  px(base)
  const patch = div('patch', { '--bg': geo.bg })
  rect(patch)
  const floor = div(`floor floor-${cls}`, {
    left: pct((b.l + b.r) / 2),
    top: pct(b.b - 0.03),
    width: pct((b.r - b.l) * 0.95),
  })
  base.append(patch, floor)
  const wrap = div(`cutout ${cls}`, {
    'clip-path': `inset(${pct(b.t)} ${pct(1 - b.r)} ${pct(1 - b.b)} ${pct(b.l)})`,
    'transform-origin': `${pct((b.l + b.r) / 2)} ${pct(b.b - 0.03)}`,
  })
  px(wrap)
  const clone = img.cloneNode(false)
  clone.removeAttribute('loading')
  clone.removeAttribute('srcset')
  clone.src = img.currentSrc || img.src
  clone.className = `${P}cutimg`
  clone.alt = ''
  clone.style.objectFit = getComputedStyle(img).objectFit
  wrap.append(clone)
  if (gloss) {
    const g = div('gloss')
    rect(g)
    wrap.append(g)
  }
  fx.under(base)
  fx.under(wrap)
  return wrap
}

function turn(pt, pivot, deg, dy = 0) {
  const a = (deg * Math.PI) / 180
  const x = pt.x - pivot.x
  const y = pt.y - pivot.y
  return { x: pivot.x + x * Math.cos(a) - y * Math.sin(a), y: pivot.y + x * Math.sin(a) + y * Math.cos(a) + dy }
}

function mist(fx, origin, { puffs = 9, drops = 12, delay = 0, seed = 1, size = 1 } = {}) {
  const r = rnd(seed)
  for (let i = 0; i < puffs; i++) {
    const ang = (182 + (r() - 0.5) * 24) * (Math.PI / 180)
    const dist = 16 + (i / Math.max(1, puffs - 1)) * 30 + r() * 6
    const s = (9 + dist * 0.42) * size
    fx.layer.append(
      div('puff', {
        left: pct(origin.x),
        top: pct(origin.y),
        '--s': s.toFixed(1),
        '--dx': (Math.cos(ang) * dist).toFixed(1),
        '--dy': (Math.sin(ang) * dist + 2 + r() * 4).toFixed(1),
        '--sc': (1 + r() * 0.5).toFixed(2),
        '--d': `${delay + i * 28 + r() * 50}ms`,
      })
    )
  }
  for (let i = 0; i < drops; i++) {
    const ang = (184 + (r() - 0.5) * 26) * (Math.PI / 180)
    const dist = 26 + r() * 30
    fx.layer.append(
      div('mistdrop', {
        left: pct(origin.x),
        top: pct(origin.y),
        '--s': (0.9 + r() * 1.1).toFixed(2),
        '--dx': (Math.cos(ang) * dist).toFixed(1),
        '--dy': (Math.sin(ang) * dist + 4 + r() * 8).toFixed(1),
        '--d': `${delay + 40 + r() * 160}ms`,
      })
    )
  }
  fx.layer.append(div('nozzle', { left: pct(origin.x), top: pct(origin.y), '--d': `${delay}ms` }))
}

function still(fx) {
  const row = div('calm')
  fx.icons.slice(0, 3).forEach(it => row.append(chip(it.icon, 'chip-sm')))
  fx.layer.append(row)
  return 1600
}

function bind(card, ctx, play) {
  const area = card && card.querySelector('.product-card-image')
  const img = area && area.querySelector('.product-card-image__picture')
  if (!area || !img) {
    return () => {}
  }
  const product = (ctx && ctx.product) || {}
  const icons = pickIcons(product)
  area.classList.add(`${P}area`)
  let run = null

  const stop = () => {
    if (!run) {
      return
    }
    clearTimeout(run.timer)
    run.nodes.forEach(n => n.remove())
    run.marks.forEach(([el, c]) => el.classList.remove(c))
    run = null
  }

  const start = () => {
    if (run || !img.complete) {
      return
    }
    const w = area.clientWidth
    const layer = div('layer')
    area.style.setProperty('--u', `${w / 100}px`)
    run = { nodes: [layer], marks: [], timer: 0 }
    let cursor = img
    const fx = {
      area,
      img,
      layer,
      geo: locate(img, product),
      icons,
      product,
      w,
      seed: hash(product.sku || product.title || 'x'),
      mark(el, cls) {
        el.classList.add(P + cls)
        run.marks.push([el, P + cls])
      },
      under(node) {
        cursor.after(node)
        cursor = node
        run.nodes.push(node)
      },
    }
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const total = calm ? still(fx) : play(fx)
    cursor.after(layer)
    run.timer = setTimeout(stop, total + 80)
  }

  const onEnter = e => {
    if (e.pointerType === 'mouse') {
      start()
    }
  }
  area.addEventListener('pointerenter', onEnter)
  area.addEventListener('click', start)
  return () => {
    area.removeEventListener('pointerenter', onEnter)
    area.removeEventListener('click', start)
    stop()
    area.classList.remove(`${P}area`)
    area.style.removeProperty('--u')
  }
}

function sway(fx) {
  fx.mark(fx.img, 'sway')
  return 1600
}

function inHand(fx) {
  if (!fx.geo) {
    return sway(fx)
  }
  bottleCutout(fx, 'hand', true)
  return 2100
}

function cloud(fx) {
  if (!fx.geo) {
    return sway(fx)
  }
  fx.mark(fx.img, 'press')
  mist(fx, fx.geo.nozzle, { puffs: 11, drops: 14, delay: 140, seed: fx.seed })
  return 1900
}

function glitter(fx) {
  if (!fx.geo) {
    return sway(fx)
  }
  const r = rnd(fx.seed + 3)
  const o = fx.geo.nozzle
  fx.mark(fx.img, 'press')
  for (let i = 0; i < 4; i++) {
    const dist = 14 + i * 9
    fx.layer.append(
      div('puff warm', {
        left: pct(o.x),
        top: pct(o.y),
        '--s': (10 + dist * 0.5).toFixed(1),
        '--dx': (-dist).toFixed(1),
        '--dy': (2 + r() * 3).toFixed(1),
        '--sc': '1.2',
        '--d': `${100 + i * 40}ms`,
      })
    )
  }
  for (let i = 0; i < 30; i++) {
    const ang = (184 + (r() - 0.5) * 34) * (Math.PI / 180)
    const dist = 14 + r() * 40
    fx.layer.append(
      div('spark', {
        left: pct(o.x),
        top: pct(o.y),
        '--s': (1 + r() * 1.6).toFixed(2),
        '--dx': (Math.cos(ang) * dist).toFixed(1),
        '--dy': (Math.sin(ang) * dist).toFixed(1),
        '--fall': (6 + r() * 16).toFixed(1),
        '--d': `${100 + r() * 300}ms`,
      })
    )
  }
  for (let i = 0; i < 7; i++) {
    const t = 0.2 + r() * 0.75
    fx.layer.append(
      div(
        'glint',
        {
          left: pct(o.x - t * 0.48),
          top: pct(o.y + (r() - 0.4) * 0.16 * t + t * 0.06),
          '--s': (3.5 + r() * 3.5).toFixed(1),
          '--d': `${240 + i * 120 + r() * 80}ms`,
        },
        '<svg viewBox="0 0 20 20"><path d="M10 0l2.2 7.8L20 10l-7.8 2.2L10 20l-2.2-7.8L0 10l7.8-2.2Z"/></svg>'
      )
    )
  }
  return 1800
}

function riseUp(fx) {
  const list = fx.icons.slice(0, fx.w < 230 ? 3 : 4)
  const n = list.length
  const tops = [24, 50, 28, 54]
  list.forEach((it, i) => {
    const x = 0.17 + (0.66 * (i + 0.5)) / n
    const el = div('rise', { left: pct(x), '--d': `${i * 160}ms`, '--sw': i % 2 ? '1' : '-1', '--top': `${tops[i]}` })
    el.append(chip(it.icon))
    const name = label(it.label.length <= 11 ? it.label : iconLabel(it.icon) || it.label.split(' ').pop())
    if (name) {
      el.append(div('name', {}, name.replace(/</g, '&lt;')))
    }
    fx.layer.append(el)
  })
  return 2400
}

function orbit(fx) {
  const list = fx.icons
  const n = list.length
  const ringEl = div('ring', { left: '50%', top: '50%' })
  list.forEach((it, i) => {
    const a = (360 * i) / n - 90
    const arm = div('arm', { transform: `rotate(${a}deg)` })
    const slot = div('slot', { '--d': `${i * 70}ms` })
    const counter = div('counter', { transform: `rotate(${-a}deg)` })
    const spin = div('spin')
    spin.append(chip(it.icon, 'chip-sm'))
    counter.append(spin)
    slot.append(counter)
    arm.append(slot)
    ringEl.append(arm)
  })
  fx.layer.append(div('pop', { left: '50%', top: '50%' }), ringEl)
  return 2300
}

const WALL = [
  [0.09, 0.12],
  [0.3, 0.06],
  [0.52, 0.1],
  [0.94, 0.14],
  [0.06, 0.4],
  [0.5, 0.42],
  [0.95, 0.5],
  [0.08, 0.68],
  [0.52, 0.72],
  [0.94, 0.8],
  [0.32, 0.5],
  [0.2, 0.88],
]

function wallpaper(fx) {
  const r = rnd(fx.seed + 7)
  fx.mark(fx.img, 'zoom')
  WALL.forEach(([x, y], i) => {
    const it = fx.icons[i % fx.icons.length]
    fx.layer.append(
      div(
        'wall',
        {
          left: pct(x),
          top: pct(y),
          '--s': (13 + r() * 6).toFixed(1),
          '--rot': `${Math.round((r() - 0.5) * 50)}deg`,
          '--d': `${80 + i * 55}ms`,
        },
        iconSvg(it.icon)
      )
    )
  })
  return 2300
}

function sprayNotes(fx) {
  if (!fx.geo) {
    return wallpaper(fx)
  }
  const g = fx.geo
  const pivot = { x: (g.bottle.l + g.bottle.r) / 2, y: g.bottle.b - 0.03 }
  bottleCutout(fx, 'tip')
  const o = turn(g.nozzle, pivot, -9, -0.04)
  mist(fx, o, { puffs: 8, drops: 8, delay: 420, seed: fx.seed + 11, size: 0.9 })
  const spots = [
    [0.4, 0.22],
    [0.17, 0.3],
    [0.38, 0.44],
    [0.15, 0.55],
    [0.34, 0.66],
  ]
  fx.icons.forEach((it, i) => {
    const [tx, ty] = spots[i % spots.length]
    const el = div('burst', {
      left: pct(o.x - 0.04),
      top: pct(o.y + 0.02),
      '--dx': ((tx - o.x + 0.04) * 100).toFixed(1),
      '--dy': ((ty - o.y - 0.02) * 100).toFixed(1),
      '--d': `${600 + i * 80}ms`,
    })
    el.append(chip(it.icon, 'chip-sm'))
    fx.layer.append(el)
  })
  return 2500
}

const make = (id, title, theme, play) => ({
  id,
  title,
  theme,
  trigger: 'tap-hover',
  apply: (cardEl, ctx) => bind(cardEl, ctx, play),
})

export const variants = [
  make('b1', 'Флакон качается', 'motion', sway),
  make('b2', 'Флакон в руке', 'motion', inHand),
  make('b3', 'Облачко спрея', 'spray', cloud),
  make('b4', 'Золотистый пшик', 'spray', glitter),
  make('b5', 'Ноты всплывают', 'notes', riseUp),
  make('b6', 'Ноты по кругу', 'notes', orbit),
  make('b7', 'Ноты на фоне', 'combo', wallpaper),
  make('b8', 'Пшик и ноты', 'combo', sprayNotes),
]

export default variants
