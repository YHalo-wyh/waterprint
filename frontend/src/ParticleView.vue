<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { points, shape, size, sparks, tone, type Shape } from './constellation'
import { mobileViewport } from './motion'

const props = defineProps<{
  shape?: number
  split?: number
  moving: boolean
  progress?: number
  depth?: number
}>()
const canvas = ref<HTMLCanvasElement>()
const targets: Shape[] = ['room', 'bottle', 'bath']
let context: CanvasRenderingContext2D | null = null
let frame = 0,
  last = 0,
  phase = 0,
  amount = 0
let stars: HTMLCanvasElement[] = []
// Interpolate from the last visible arrangement, even if another tab is tapped mid-transition.
const positions = new Float32Array(size * 3)
const sourceShape = new Float32Array(size * 3)
let targetShape: Float32Array | undefined
let changedAt: number | undefined
let sourceRoom = 0
let room = 0
function arrangement(target: Float32Array, now: number) {
  const isRoom = props.shape === 0 ? 1 : 0
  if (targetShape !== target) {
    if (targetShape && props.moving) {
      sourceShape.set(positions)
      sourceRoom = room
      changedAt = now
    } else {
      positions.set(target)
    }
    targetShape = target
  }
  if (changedAt === undefined || !props.moving || now - changedAt >= 520) {
    if (changedAt !== undefined) positions.set(target)
    changedAt = undefined
    room = isRoom
    return target
  }
  const t = (now - changedAt) / 520
  const mix = t * t * (3 - 2 * t)
  room = sourceRoom + (isRoom - sourceRoom) * mix
  for (let i = 0; i < target.length; i++) {
    positions[i] = sourceShape[i] + (target[i] - sourceShape[i]) * mix
  }
  return positions
}
const waves: { x: number; y: number; start: number }[] = []
function pulse(event: PointerEvent) {
  if (!props.moving || !canvas.value) return
  const r = canvas.value.getBoundingClientRect()
  waves.push({
    x: ((event.clientX - r.left) * 800) / r.width,
    y: ((event.clientY - r.top) * 660) / r.height,
    start: performance.now(),
  })
  if (waves.length > 4) waves.shift()
}
defineExpose({ pulse })
function draw() {
  if (!context) return
  const c = context,
    w = 800,
    h = 660
  const now = performance.now()
  while (waves.length && (!props.moving || now - waves[0].start > 1100)) waves.shift()
  const ripples = waves.map((wave) => ({ ...wave, age: (now - wave.start) / 1100 }))
  const split = props.split
  const a = shape('drop')
  const b = arrangement(shape(split == null ? 'lock' : targets[props.shape ?? 0]), now)
  const cut = ((split ?? 0) * w) / 100
  const target = props.progress ?? 0
  const step = mobileViewport.matches ? 2 : 1
  const delta = (0.43 - Math.min(1, (props.depth ?? 0) / 2.8)) * 0.67
  const tilt = 0.04 * Math.sin(phase)
  amount = props.moving ? amount + (target - amount) * 0.18 : target
  c.clearRect(0, 0, w, h)
  c.globalCompositeOperation = 'source-over'
  for (const side of split == null ? [1] : [0, 1]) {
    c.save()
    c.beginPath()
    c.rect(side ? cut : 0, 0, side ? w - cut : cut, h)
    c.clip()
    const blend = split == null ? amount : side
    const burst = 0.8 * blend * (1 - blend)
    for (let i = 0; i < size; i += step) {
      const p = points[i],
        j = i * 3
      let x = a[j] + (b[j] - a[j]) * blend + burst * p.a
      let y = a[j + 1] + (b[j + 1] - a[j + 1]) * blend + burst * p.b
      const z = a[j + 2] + (b[j + 2] - a[j + 2]) * blend
      if (split != null && side && room) {
        if (i % 3 === 0) y += room * (delta + 0.03 * Math.sin(phase * 2 + x * 9))
        else y += room * delta * (0.5 - 0.5 * p.y)
      }
      x += tilt * z
      const dx = w * 0.5 + 272 * x,
        dy = h * 0.5 + 272 * y
      const radius = (8 + 3 * p.c + 3 * z) * (i % 34 === 0 ? 1.55 : 1) * (step === 2 ? 1.26 : 1)
      // A pulse can move a spark up to 40px across the divider.
      const margin = radius / 2 + (ripples.length ? 40 : 0)
      if (split != null && (side ? dx + margin < cut : dx - margin > cut)) continue
      let shiftX = 0,
        shiftY = 0
      for (const wave of ripples) {
        const vx = dx - wave.x,
          vy = dy - wave.y,
          d = Math.sqrt(vx * vx + vy * vy) + 1
        const t = wave.age - d / 1050
        if (t < 0 || t > 0.65) continue
        const push = Math.sin(t * 11) * Math.exp(-t * 5 - d / 280) * 66
        shiftX += (vx / d) * push
        shiftY += (vy / d) * push
      }
      c.globalAlpha = Math.max(0.17, Math.min(1, 0.64 + z * 0.38 + 0.16 * Math.sin(phase + i)))
      const index = side && split != null ? (i % 11 === 0 ? 2 : i % 3 === 0 ? 4 : 3) : tone(i, y, z, phase)
      const strength = 1 / Math.max(1, Math.sqrt(shiftX * shiftX + shiftY * shiftY) / 40)
      c.drawImage(
        stars[index],
        dx + shiftX * strength - radius / 2,
        dy + shiftY * strength - radius / 2,
        radius,
        radius,
      )
    }
    c.restore()
  }
  c.globalAlpha = 0.65
  for (let i = 0; i < 126; i++) {
    const x = (i * 239.53) % w,
      y = (i * i * 13.69 + Math.sin(i + phase) * 6 + h) % h
    c.drawImage(stars[i % 7], x, y, 3 + (i % 8), 3 + (i % 8))
  }
  for (const wave of ripples) {
    c.globalAlpha = (1 - wave.age) ** 3 * 0.6
    c.beginPath()
    c.arc(wave.x, wave.y, wave.age * 480, 0, Math.PI * 2)
    c.lineWidth = 2
    c.strokeStyle = '#18aaff'
    c.stroke()
  }
  c.globalAlpha = 1
}
let dirty = false
function animate(time: number) {
  frame = 0
  if (document.hidden) return
  if (dirty || time - last > 41) {
    if (props.moving) phase += Math.min(60, time - last) / 1000
    last = time
    draw()
    dirty = false
  }
  if (props.moving) frame = requestAnimationFrame(animate)
}
function update() {
  dirty = true
  if (!frame && !document.hidden) frame = requestAnimationFrame(animate)
}
watch(() => [props.shape, props.split, props.progress, props.depth], update)
watch(() => props.moving, update)
onMounted(() => {
  const node = canvas.value!
  context = node.getContext('2d')
  stars = sparks(node)
  mobileViewport.addEventListener('change', update)
  document.addEventListener('visibilitychange', update)
  update()
})
onBeforeUnmount(() => {
  mobileViewport.removeEventListener('change', update)
  document.removeEventListener('visibilitychange', update)
  cancelAnimationFrame(frame)
})
</script>

<template>
  <canvas ref="canvas" width="800" height="660" aria-hidden="true"></canvas>
</template>
