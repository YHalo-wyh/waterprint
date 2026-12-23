// Screen-space projections of the same set of points, indexed consistently for morphing.
export const tau = Math.PI * 2
export const size = 4650
export const points = Array.from({ length: size }, (_, i) => {
  const y = (2 * (i + 0.5)) / size - 1
  const radius = Math.sqrt(1 - y * y)
  const angle = i * 2.39996323
  return {
    x: radius * Math.sin(angle),
    y,
    z: radius * Math.cos(angle),
    angle,
    a: Math.sin(i * 17.43) * 0.5,
    b: Math.sin(i * 8.944) * 0.5,
    c: Math.cos(i * 1.346) * 0.5,
  }
})
export type Shape = 'drop' | 'orbit' | 'stream' | 'shower' | 'lock' | 'room' | 'bottle' | 'bath'
export const geometry = new Map<Shape, Float32Array>()
export function shape(name: Shape) {
  const cached = geometry.get(name)
  if (cached) return cached
  const vertices = new Float32Array(size * 3)
  points.forEach((p, i) => {
    const { x, y, z, angle } = p
    const u = ((i % 75) / 74) * 2 - 1,
      v = (Math.floor(i / 75) / 61) * 2 - 1
    let X = x,
      Y = y,
      Z = z
    switch (name) {
      case 'drop': {
        const f = Math.pow((y + 1) / 2, 0.63) * (1 + 0.045 * Math.sin(8 * y + 4 * z))
        X = x * f
        Z = z * f
        Y = y * 0.99
        break
      }
      case 'orbit': {
        const radius = 1 + 0.085 * z + 0.036 * Math.sin(angle * 3)
        X = Math.cos(angle) * radius
        Y = Math.sin(angle) * radius
        Z = p.c * 0.2
        break
      }
      case 'shower':
        X = u * (1 + y * 0.23)
        Y = y
        Z = z * 0.4
        break
      case 'stream':
        X = v * 1.2
        Y = 0.34 * Math.sin(4 * v + u * 1.6) + u * 0.24
        Z = x * 0.2
        break
      case 'lock':
        if (i % 3 === 0) {
          const t = ((y + 1) * Math.PI) / 2
          X = (0.46 + 0.066 * x) * Math.cos(t)
          Y = -0.16 - (0.7 + 0.057 * z) * Math.sin(t)
          Z = p.a * 0.2
        } else {
          X = u * 0.72
          Y = 0.31 + 0.56 * v
          Z = z * 0.3
          if (X ** 2 + (Y - 0.26) ** 2 < 0.022 || (Y > 0.26 && Y < 0.59 && Math.abs(X) < 0.08)) {
            X = Math.sign(X || 1) * 0.16
            Z = 0.12
          }
        }
        break
      case 'bottle': {
        const radius = y < -0.93 ? 0.22 : y < -0.72 ? 0.18 : y < -0.5 ? 0.18 + (y + 0.72) * 1.94 : 0.61
        const rib =
          Math.abs(y - 0.7) < 0.047 || Math.abs(y - 0.22) < 0.046 || Math.abs(y + 0.26) < 0.05 ? 1.07 : 1
        X = radius * rib * Math.cos(angle)
        Z = radius * rib * Math.sin(angle)
        Y = y + 0.065 * Z
        break
      }
      case 'room': {
        const back = i % 3 === 0
        const a = back ? u : i % 3 === 1 ? -1 : u,
          b = back ? v : i % 3 === 1 ? v : 1
        X = (a + b) * 0.55
        Y = (b - a) * 0.24 + (back ? -0.32 : 0.08 + 0.4 * y)
        Z = (b - a) * 0.35
        break
      }
      case 'bath': {
        if (i % 6 === 0) {
          X = x * 0.91
          Y = y * 0.14 - 0.15
          Z = z * 0.31
        } else if (i % 13 === 0) {
          X = 0.64 + p.a * 0.6
          Y = -0.5 + y * 0.42
          Z = z * 0.3
        } else {
          const f = y < -0.85 ? 1.1 : 0.97 - 0.11 * y
          X = Math.cos(angle) * f
          Y = 0.22 + 0.34 * y + Math.sin(angle) * 0.16
          Z = Math.sin(angle) * 0.45
        }
        break
      }
    }
    vertices.set([X, Y, Z], 3 * i)
  })
  geometry.set(name, vertices)
  return vertices
}

export function sparks(node: HTMLElement) {
  const style = getComputedStyle(node)
  return ['lapis', 'current', 'deep', 'tide', 'spray', 'glint', 'reef'].map((token, i) => {
    const sprite = document.createElement('canvas')
    sprite.width = sprite.height = 36
    const c = sprite.getContext('2d')!
    c.strokeStyle = c.fillStyle = c.shadowColor = style.getPropertyValue('--' + token).trim()
    const tint = style.getPropertyValue('--' + token).trim()
    const light = style.getPropertyValue('--white').trim()
    const glass = c.createRadialGradient(13, 10, 1, 18, 18, 16)
    glass.addColorStop(0, light)
    glass.addColorStop(0.42, tint)
    glass.addColorStop(0.95, tint)
    glass.addColorStop(1, light)
    c.beginPath()
    c.arc(18, 18, 15, 0, tau)
    c.fillStyle = glass
    c.fill()
    c.fillStyle = light
    c.beginPath()
    c.arc(12 + (i % 3), 10, 3.3, 0, tau)
    c.fill()
    return sprite
  })
}
export function tone(i: number, y: number, z: number, t: number) {
  const band = Math.sin(6 * y + z * 2 + t * 0.47) + Math.cos(4 * z + y * 3 + t * 0.3)
  return i % 17 === 0
    ? 5
    : i % 11 === 0
      ? 4
      : band > 1.08
        ? 2
        : band > 0.32
          ? 1
          : band > -0.4
            ? 0
            : band > -1
              ? 3
              : i % 4 === 0
                ? 6
                : 5
}
