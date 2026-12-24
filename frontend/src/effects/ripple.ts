import type { Report } from '../stores/waterprint'
type Months = Report['monthStats']
export const turn = 2 * Math.PI
export function rippleMonths(months: Months) {
  return Array.from({ length: 12 }, (_, i) => months.find((m) => m.month === i + 1)?.count ?? 0)
}
export function drawRipple(
  c: CanvasRenderingContext2D,
  months: Months,
  style: CSSStyleDeclaration,
  active = -1,
) {
  const values = rippleMonths(months)
  const peak = Math.max(...values, 1)
  const tint = (token: string) => style.getPropertyValue('--' + token).trim()
  const light = tint('spray'),
    blue = tint('blue'),
    ink = tint('deep'),
    white = tint('white')
  const wash = c.createRadialGradient(0, 0, 0, 0, 0, 299)
  wash.addColorStop(0, white)
  wash.addColorStop(0.68, tint('sky'))
  wash.addColorStop(1, white)
  c.save()
  c.fillStyle = wash
  c.beginPath()
  c.arc(0, 0, 298, 0, turn)
  c.fill()
  const wave = c.createLinearGradient(-139, -189, 150, 174)
  wave.addColorStop(0, light)
  wave.addColorStop(0.38, ink)
  wave.addColorStop(0.65, tint('current'))
  wave.addColorStop(1, tint('tide'))
  // A crest at each of the twelve month angles. Only the outer line carries the readings.
  const samples = 480
  for (let ring = 0; ring < 42; ring++) {
    const t = ring / 41
    c.beginPath()
    for (let i = 0; i <= samples; i++) {
      const pos = (i / samples) * 12
      const m = Math.floor(pos)
      const k = (1 - Math.cos(Math.PI * (pos - m))) / 2
      const fraction = ((1 - k) * values[m % 12] + k * values[(m + 1) % 12]) / peak
      const a = (pos * turn) / 12
      const offset =
        Math.sin(a * 3 + 7 * t) + 0.64 * Math.cos(a * 5 - 6 * t) + 0.26 * Math.sin(11 * a - 9 * t)
      const radius = 28 + 124 * t + 84 * fraction * t ** 1.55 + 13 * offset * Math.sin(t * Math.PI)
      const angle = a + 0.27 * Math.sin(t * turn) * Math.sin(a * 2 + 0.6)
      c.lineTo(Math.sin(angle) * radius, -Math.cos(angle) * radius)
    }
    c.closePath()
    c.strokeStyle = wave
    c.globalAlpha = ring === 41 ? 1 : 0.46 + 0.26 * Math.sin(ring * 0.37) + 0.15 * t
    c.lineWidth = ring === 41 ? 3.2 : 1.5
    c.stroke()
  }
  c.globalAlpha = 1
  c.font = '500 17px ' + tint('font-number')
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  values.forEach((n, i) => {
    const x = Math.sin((i * turn) / 12),
      y = -Math.cos((i * turn) / 12),
      radius = 152 + (84 * n) / peak
    c.strokeStyle = tint('inkline')
    c.lineWidth = 1.7
    c.beginPath()
    c.moveTo(x * radius, y * radius)
    c.lineTo(x * 251, y * 251)
    c.stroke()
    c.fillStyle = active === i ? blue : n ? ink : tint('track')
    c.beginPath()
    c.arc(x * radius, y * radius, active === i ? 8 : 4, 0, turn)
    c.fill()
    if (active === i) {
      c.beginPath()
      c.arc(x * 273, y * 273, 21, 0, turn)
      c.fill()
      c.fillStyle = white
    }
    c.fillText(String(i + 1).padStart(2, '0'), x * 273, y * 273)
  })
  const pearl = c.createRadialGradient(-7, -10, 1, 1, 1, 22)
  pearl.addColorStop(0, white)
  pearl.addColorStop(0.32, light)
  pearl.addColorStop(0.92, ink)
  pearl.addColorStop(1, light)
  c.fillStyle = pearl
  c.beginPath()
  c.arc(0, 0, 23, 0, turn)
  c.fill()
  c.restore()
}
