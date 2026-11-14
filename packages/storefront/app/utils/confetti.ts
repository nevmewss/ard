const COLORS = ['#d60000', '#ff5a5f', '#ffc83d', '#1e88e5', '#20c267', '#f48fb1', '#ffffff']
const LIFE_MS = 3200

function between(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

function anyColor(): string {
  return COLORS[Math.floor(Math.random() * COLORS.length)] ?? '#ffffff'
}

interface ConfettiOptions {
  origin?: { x: number; y: number }
  count?: number
  ribbons?: number
}

export function confetti(
  canvas: HTMLCanvasElement,
  { origin, count = 140, ribbons: ribbonCount = 14 }: ConfettiOptions = {}
): () => void {
  const context = canvas.getContext('2d')
  if (!context) {
    return () => undefined
  }
  const width = window.innerWidth
  const height = window.innerHeight
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  context.scale(ratio, ratio)

  const bits = Array.from({ length: count }, (_, index) => {
    const side = index % 2 ? -1 : 1
    const angle = origin ? between(0, 6.28) : (between(55, 82) * Math.PI) / 180
    const speed = origin ? between(4, 11) : between(9, 17)
    return {
      x: origin ? origin.x : side > 0 ? 0 : width,
      y: origin ? origin.y : height * 0.85,
      vx: Math.cos(angle) * speed * (origin ? 1 : side),
      vy: origin ? Math.sin(angle) * speed - 3 : -Math.sin(angle) * speed,
      turn: between(0, 6.28),
      spinBy: between(-0.3, 0.3),
      flip: between(0, 6.28),
      size: between(6, 11),
      color: anyColor(),
    }
  })
  const ribbons = Array.from({ length: ribbonCount }, () => ({
    x: between(0.05, 0.95) * width,
    y: between(-height * 0.6, -40),
    vy: between(2.2, 3.6),
    amp: between(6, 12),
    len: between(70, 120),
    phase: between(0, 6.28),
    color: anyColor(),
  }))

  let first = -1
  let last = 0
  let frameId = 0

  const frame = (now: number) => {
    if (first < 0) {
      first = now
      last = now
    }
    const age = now - first
    const step = Math.min(3, (now - last) / 16.7)
    last = now
    context.clearRect(0, 0, width, height)
    if (age >= LIFE_MS) {
      return
    }
    context.globalAlpha = Math.min(1, (LIFE_MS - age) / 600)
    for (const bit of bits) {
      bit.vy = Math.min(bit.vy + 0.32 * step, 3.5)
      bit.vx *= Math.pow(0.985, step)
      bit.x += bit.vx * step
      bit.y += bit.vy * step
      bit.turn += bit.spinBy * step
      bit.flip += 0.12 * step
      context.save()
      context.translate(bit.x, bit.y)
      context.rotate(bit.turn)
      context.scale(1, Math.cos(bit.flip))
      context.fillStyle = bit.color
      context.fillRect(-bit.size / 2, -bit.size / 4, bit.size, bit.size / 2)
      context.restore()
    }
    context.lineWidth = 3
    context.lineCap = 'round'
    for (const ribbon of ribbons) {
      ribbon.y += ribbon.vy * step
      ribbon.phase += 0.08 * step
      context.strokeStyle = ribbon.color
      context.beginPath()
      for (let t = 0; t <= ribbon.len; t += 6) {
        const x = ribbon.x + Math.sin(ribbon.phase + t * 0.09) * ribbon.amp
        if (t) {
          context.lineTo(x, ribbon.y + t)
        } else {
          context.moveTo(x, ribbon.y)
        }
      }
      context.stroke()
    }
    frameId = requestAnimationFrame(frame)
  }

  frameId = requestAnimationFrame(frame)
  return () => cancelAnimationFrame(frameId)
}
