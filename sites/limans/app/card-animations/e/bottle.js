import { locate } from '../b/locate.js'

// Where our LIMANS bottle stands on a product photo, as fractions of the photo, plus the silhouette numbers the hold animation needs.
// The 100 ml bottle is found by its black label: the glass is always about 1.53 label widths wide, the cap starts 1.08 widths above the label.
// Measured on the current test-2 photos, where GEOMETRY[100] of group b (parfumer.shop photos) is off by a few percent.

// The label is the one big solid black block, so it is taken as the span of columns and rows where most of the dark pixels sit; dark garnish does not move it.
function findLabel(img) {
  const N = 180
  const c = document.createElement('canvas')
  c.width = N
  c.height = N
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, N, N)
  const d = g.getImageData(0, 0, N, N).data
  const dark = (x, y) => {
    const k = (y * N + x) * 4
    return d[k] < 60 && d[k + 1] < 60 && d[k + 2] < 60
  }
  const yA = Math.round(N * 0.28)
  const yB = Math.round(N * 0.75)
  const xA = Math.round(N * 0.57)
  const xB = Math.round(N * 0.96)
  // First and last index where at least half of the best count is reached; the white text inside the label must not split it.
  const span = (counts, from) => {
    const top = Math.max(...counts)
    const hit = counts.map(v => v >= top * 0.5)
    return [from + hit.indexOf(true), from + hit.lastIndexOf(true), top]
  }
  const cols = Array.from({ length: xB - xA }, (_, i) => {
    let n = 0
    for (let y = yA; y < yB; y++) {
      n += dark(xA + i, y) ? 1 : 0
    }
    return n
  })
  const [x0, x1, top] = span(cols, xA)
  const rows = Array.from({ length: yB - yA }, (_, i) => {
    let n = 0
    for (let x = x0; x <= x1; x++) {
      n += dark(x, yA + i) ? 1 : 0
    }
    return n
  })
  const [y0, y1] = span(rows, yA)
  const w = (x1 - x0) / N
  const h = (y1 - y0) / N
  if (top < N * 0.1 || w < 0.12 || w > 0.32 || h < 0.1 || h > 0.32) {
    return null
  }
  return { cx: (x0 + x1) / 2 / N, w, top: y0 / N, bottom: y1 / N }
}

// A vial is the same black label, but narrow; the search window stops before the black cap that lies beside it.
// Its top and bottom are where the background starts above and below the label along the middle of the vial.
function findVial(img) {
  const N = 180
  const c = document.createElement('canvas')
  c.width = N
  c.height = N
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, N, N)
  const d = g.getImageData(0, 0, N, N).data
  const dark = (x, y) => d[(y * N + x) * 4] < 55 && d[(y * N + x) * 4 + 1] < 55 && d[(y * N + x) * 4 + 2] < 55
  let x0 = N
  let x1 = -1
  let y0 = N
  let y1 = -1
  for (let y = Math.round(N * 0.4); y < Math.round(N * 0.66); y++) {
    for (let x = Math.round(N * 0.58); x < Math.round(N * 0.82); x++) {
      if (dark(x, y)) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
    }
  }
  const w = (x1 - x0) / N
  if (x1 < 0 || w < 0.03 || w > 0.11 || (y1 - y0) / N < 0.06) {
    return null
  }
  const x = Math.round((x0 + x1) / 2)
  const blank = y =>
    [-2, -1, 0, 1, 2].every(
      o => d[(y * N + x + o) * 4] > 236 && d[(y * N + x + o) * 4 + 1] > 236 && d[(y * N + x + o) * 4 + 2] > 236
    )
  let top = y0
  let gap = 0
  while (top > 2 && gap < 3) {
    top--
    gap = blank(top) ? gap + 1 : 0
  }
  top += gap
  let bottom = y1
  gap = 0
  while (bottom < N - 3 && gap < 3) {
    bottom++
    gap = blank(bottom) ? gap + 1 : 0
  }
  bottom -= gap
  if ((bottom - top) / N < 0.3) {
    return null
  }
  const cx = x / N
  const hw = w * 0.6
  return {
    l: cx - hw,
    r: cx + hw,
    t: top / N - 0.012,
    b: Math.min(0.97, bottom / N + 0.02),
    hw,
    capw: hw * 0.85,
    sh: top / N + 0.03,
    nozzle: { x: cx, y: top / N + 0.035 },
  }
}

const found = new Map()

export function bottleShape(img, product) {
  const key = img.currentSrc || img.src
  if (!found.has(key)) {
    found.set(key, measure(img, product))
  }
  return found.get(key)
}

function measure(img, product) {
  const ml = Number(product?.volumeMl) || Number((String(product?.title || '').match(/(\d+)\s*мл/i) || [])[1]) || 100
  if (ml > 10) {
    const label = (() => {
      try {
        return findLabel(img)
      } catch {
        return null
      }
    })()
    if (label) {
      const hw = label.w * 0.767
      const t = label.top - label.w * 1.08
      return {
        l: label.cx - hw,
        r: label.cx + hw,
        t,
        b: label.bottom + label.w * 0.98,
        hw,
        capw: label.w * 0.26,
        sh: t + label.w * 0.69,
        nozzle: { x: label.cx, y: t + 0.03 },
      }
    }
  }
  const vial = (() => {
    try {
      return findVial(img)
    } catch {
      return null
    }
  })()
  if (vial) {
    return vial
  }
  const { bottle: b, nozzle } = locate(img, product)
  const hw = (b.r - b.l) / 2
  return { l: b.l, r: b.r, t: b.t, b: b.b, hw, capw: hw * 0.85, sh: b.t + 0.04, nozzle }
}

const masks = new Map()

// The bottle silhouette as two mask images: per row, everything between the leftmost and rightmost pixel that differs from the white background.
// "cut" is exact and goes on the lifted copy; "patch" is a little fatter and hides the original bottle; the reflection under it stays.
// A polygon from the label geometry would leave white corners around the sprayer that hide the hand, and a box patch eats the garnish beside the vial.
export function bottleMasks(img, s) {
  const key = img.currentSrc || img.src
  if (!masks.has(key)) {
    masks.set(key, drawMasks(img, s))
  }
  return masks.get(key)
}

function drawMasks(img, s) {
  const N = 240
  const src = document.createElement('canvas')
  src.width = N
  src.height = N
  const g = src.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, N, N)
  const d = g.getImageData(0, 0, N, N).data
  const cut = document.createElement('canvas')
  const patch = document.createElement('canvas')
  cut.width = patch.width = N
  cut.height = patch.height = N
  const c = cut.getContext('2d')
  const p = patch.getContext('2d')
  // The sprayer nozzle sticks out sideways, so the top quarter may reach further than the glass.
  const xl = Math.max(0, Math.floor((s.l - 0.045) * N))
  const xr = Math.min(N - 1, Math.ceil((s.r + 0.045) * N))
  const yTop = Math.floor((s.t - 0.03) * N)
  const yBottom = Math.ceil(s.b * N)
  const topRows = Math.round(yTop + (yBottom - yTop) * 0.25)
  const inside = (x, y) => y < topRows || (x >= Math.ceil(s.l * N) && x <= Math.floor(s.r * N))
  const diff = (x, y) => {
    const k = (y * N + x) * 4
    return Math.max(253 - d[k], 253 - d[k + 1], 253 - d[k + 2])
  }
  // The fill runs over a version of the bottle widened by 2 pixels, so a bright highlight stripe cannot cut off part of the sprayer.
  const near = new Uint8Array(N * N)
  for (let y = yTop; y <= yBottom; y++) {
    for (let x = xl; x <= xr; x++) {
      if (inside(x, y) && diff(x, y) > 9) {
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            near[(y + dy) * N + x + dx] = 1
          }
        }
      }
    }
  }
  // Flood fill from the middle of the label: garnish standing next to the bottle is not connected to it.
  const seen = new Uint8Array(N * N)
  const stack = [[Math.round(((s.l + s.r) / 2) * N), Math.round(((s.t + s.b) / 2) * N)]]
  const first = new Array(N).fill(-1)
  const last = new Array(N).fill(-1)
  while (stack.length) {
    const [x, y] = stack.pop()
    if (x < xl || x > xr || y < yTop || y > yBottom || seen[y * N + x] || !near[y * N + x]) {
      continue
    }
    seen[y * N + x] = 1
    if (diff(x, y) > 9) {
      first[y] = first[y] < 0 ? x : Math.min(first[y], x)
      last[y] = Math.max(last[y], x)
    }
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        stack.push([x + dx, y + dy])
      }
    }
  }
  // The cut is as opaque as the pixel differs from the background, so white gaps beside a thin vial and its clear glass let the hand show through.
  const shape = c.createImageData(N, N)
  // A vial's box reaches into its long pale reflection, which would lie over the palm as a block; the real glass base ends at its last dark rim row.
  let yBase = yBottom
  if (s.hw < 0.08) {
    const dark = y => {
      for (let x = Math.ceil(s.l * N); x <= Math.floor(s.r * N); x++) {
        const k = (y * N + x) * 4
        if (Math.max(d[k], d[k + 1], d[k + 2]) < 110) {
          return true
        }
      }
      return false
    }
    yBase = Math.round(((s.t + s.b) / 2) * N)
    for (let y = yBase; y <= yBottom; y++) {
      if (dark(y)) {
        yBase = y
      }
    }
    yBase += 1
  }
  for (let y = yTop; y <= yBase; y++) {
    if (first[y] < 0) {
      continue
    }
    for (let x = first[y]; x <= last[y]; x++) {
      const k = (y * N + x) * 4
      // Our bottles are gold, clear and black; a saturated blue pixel at the edge belongs to garnish touching the glass.
      const garnish = d[k + 2] - Math.max(d[k], d[k + 1]) > 35
      const a = garnish || !inside(x, y) ? 0 : Math.min(255, Math.max(0, (diff(x, y) - 5) * 14))
      shape.data[(y * N + x) * 4 + 3] = a
      if (a > 30) {
        p.fillRect(x - 1, y - 1, 3, 3)
      }
    }
  }
  // Bits of the sprayer that the fill did not reach (a nozzle lip beside it) are wiped from the original, so nothing is left behind when the bottle lifts.
  const mid = ((s.l + s.r) / 2) * N
  const half = ((s.r - s.l) / 2 + 0.06) * N
  p.fillRect(mid - half, yTop, 2 * half, topRows - yTop)
  c.putImageData(shape, 0, 0)
  return { cut: `url(${cut.toDataURL('image/png')})`, patch: `url(${patch.toDataURL('image/png')})` }
}
