// Measured on parfumer.shop photos (fractions of the photo): our bottle always stands right, its sprayer at the same spot per volume.
const GEOMETRY = {
  100: { nozzle: { x: 0.668, y: 0.163 }, bottle: { l: 0.545, t: 0.1, r: 0.905, b: 0.93 } },
  10: { nozzle: { x: 0.692, y: 0.19 }, bottle: { l: 0.648, t: 0.13, r: 0.785, b: 0.905 } },
  5: { nozzle: { x: 0.668, y: 0.305 }, bottle: { l: 0.628, t: 0.255, r: 0.752, b: 0.91 } },
}

function geometryFor(product) {
  const p = product || {}
  const ml = Number(p.volumeMl) || Number((String(p.title || '').match(/(\d+)\s*мл/i) || [])[1]) || 100
  return GEOMETRY[ml <= 5 ? 5 : ml <= 10 ? 10 : 100]
}

// Small vials stand in slightly different places from photo to photo, so they are found by their black label.
function findVial(img) {
  const N = 160
  const c = document.createElement('canvas')
  c.width = N
  c.height = N
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, N, N)
  const d = g.getImageData(0, 0, N, N).data
  const px = (x, y) => (y * N + x) * 4
  const dark = (x, y) => d[px(x, y)] < 55 && d[px(x, y) + 1] < 55 && d[px(x, y) + 2] < 55
  const bgRow = (cx, y) =>
    [-2, -1, 0, 1, 2].every(o => {
      const k = px(cx + o, y)
      return d[k] > 236 && d[k + 1] > 236 && d[k + 2] > 236
    })
  let x0 = N
  let x1 = -1
  let y0 = N
  let y1 = -1
  for (let y = Math.round(N * 0.42); y < Math.round(N * 0.7); y++) {
    for (let x = Math.round(N * 0.55); x < Math.round(N * 0.88); x++) {
      if (dark(x, y)) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
    }
  }
  const w = (x1 - x0) / N
  if (x1 < 0 || w < 0.04 || w > 0.15 || (y1 - y0) / N < 0.08) {
    return null
  }
  const cx = Math.round((x0 + x1) / 2)
  let top = y0
  let gap = 0
  while (top > 2 && gap < 3) {
    top--
    gap = bgRow(cx, top) ? gap + 1 : 0
  }
  top += gap
  let bot = y1
  gap = 0
  while (bot < N - 3 && gap < 3) {
    bot++
    gap = bgRow(cx, bot) ? gap + 1 : 0
  }
  bot -= gap
  if ((y1 - top) / N < 0.15) {
    return null
  }
  const pad = w * 0.5
  return {
    nozzle: { x: x0 / N, y: top / N + 0.035 },
    bottle: { l: x0 / N - pad, t: Math.max(0, top / N - 0.012), r: x1 / N + pad, b: Math.min(0.97, bot / N + 0.02) },
  }
}

const located = new Map()

export function locate(img, product) {
  const geo = geometryFor(product)
  if (geo === GEOMETRY[100]) {
    return geo
  }
  const key = img.currentSrc || img.src
  if (!located.has(key)) {
    let found
    try {
      found = findVial(img)
    } catch {
      // canvas read can fail on a cross-origin photo, the measured geometry is used then
    }
    located.set(key, found || geo)
  }
  return located.get(key)
}
