<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { points, shape, sparks, size, tone, type Shape } from './constellation'
const props = defineProps<{ still: boolean; chapters: string[][] }>()
const node = ref<HTMLCanvasElement>()
let c: CanvasRenderingContext2D | null = null
let sprites: HTMLCanvasElement[] = []
let frame = 0,
  previous = 0,
  elapsed = 0,
  needsDraw = true
type Anchor = { top: number; x: number; y: number; radius: number; alpha: number; coords: Float32Array }
let anchors: Anchor[] = []
let resize: ResizeObserver
let pointerX = 0,
  pointerY = 0,
  dragX = 0,
  dragY = 0
let splashes: number[] = []

function measure() {
  if (!node.value) return
  const width = innerWidth,
    height = innerHeight
  const dpr = Math.min(devicePixelRatio, 1.65)
  node.value.width = width * dpr
  node.value.height = height * dpr
  c?.setTransform(dpr, 0, 0, dpr, 0, 0)
  anchors = props.chapters.flatMap(([id]) => {
    const section = document.getElementById(id)
    if (!section) return []
    const rect = section.getBoundingClientRect()
    const target = section.querySelector<HTMLElement>('[data-stars]')
    const box = target?.getBoundingClientRect() ?? rect
    return [
      {
        top: rect.top + scrollY,
        x: box.left + box.width / 2,
        y: box.top - rect.top + box.height / 2,
        radius: Math.min(box.width, box.height) * 0.5,
        alpha: Number(target?.dataset.brightness ?? 0.12),
        coords: shape((target?.dataset.stars ?? 'stream') as Shape),
      },
    ]
  })
  requestDraw()
}
function draw() {
  if (!c || !anchors.length) return
  const w = innerWidth,
    h = innerHeight
  let n = 0
  while (anchors[n + 1] && anchors[n + 1].top <= scrollY) n++
  const start = anchors[n],
    end = anchors[n + 1] ?? start
  // Each point travels between the two chapter shapes, spreading out midway.
  let fraction = Math.max(0, Math.min(1, (scrollY - start.top) / Math.max(1, end.top - start.top)))
  if (props.still) fraction = Math.round(fraction)
  const blend = fraction * fraction * (3 - 2 * fraction)
  const mix = (a: number, b: number) => a + (b - a) * blend
  const burst = Math.sin(blend * Math.PI)
  const alpha = mix(start.alpha, end.alpha)
  const cx = mix(start.x, end.x),
    cy = mix(start.y, end.y)
  const radius = mix(start.radius, end.radius)
  const t = elapsed
  splashes = splashes.filter((at) => t - at < 1.55)
  const ages = splashes.map((at) => t - at)
  const pulse = Math.tanh(ages.reduce((v, a) => v + Math.sin(8 * a) * Math.exp(-2.5 * a), 0))
  const lift = 0.045 * Math.sin(t * 1.8) - pulse * 0.06
  const breath = 0.022 * Math.cos(t * 1.8) + pulse * 0.04
  dragX += (pointerX - dragX) * (pointerX ? 0.52 : 0.23)
  dragY += (pointerY - dragY) * (pointerY ? 0.52 : 0.23)
  const hero = n === 0 ? 1 - blend : 0
  const brightness = alpha * (1 + 0.09 * pulse * hero) + 0.68 * burst
  c.clearRect(0, 0, w, h)
  c.globalCompositeOperation = 'source-over'
  const twist = t * 0.29 + Math.sin(t * 0.59) * 0.26 + burst * 1.4
  const sin = Math.sin(twist),
    cos = Math.cos(twist)
  for (let i = 0; i < size; i++) {
    const p = points[i],
      j = i * 3
    const scattered = i % (w < 761 ? 115 : 67) === 0
    if (!scattered && (brightness < 0.002 || (alpha < 0.18 && burst < 0.2 && i % 3))) continue
    const x = mix(start.coords[j], end.coords[j])
    const y = mix(start.coords[j + 1], end.coords[j + 1])
    const z = mix(start.coords[j + 2], end.coords[j + 2])
    const cloud = burst * (1.72 + p.c)
    const front = hero ? (z * cos - x * sin) * hero + z * (1 - hero) : z
    const px = hero ? x + (x * cos + z * sin - x) * hero : x
    let wave = 0
    if (hero)
      for (const a of ages) {
        const d = y + 1.1 - a * 2.4
        wave += 0.052 * Math.exp(-d * d * 19) * (1 - a / 1.55)
      }
    wave = Math.min(wave, 0.075)
    const drift = hero ? Math.sin(y * 8 + t * 2.35 + front * 2) : 0
    const dx =
      cx +
      radius *
        (px + cloud * p.a + hero * (px * (breath + wave + 0.018 * drift) + 0.016 * drift + p.a * wave)) +
      dragX * hero * (1 - y * 0.24) +
      burst * p.c * w * 0.55
    const dy =
      cy +
      radius * (y + cloud * p.b + hero * (lift - breath * y * 0.56 + 0.014 * drift + wave * p.b)) +
      dragY * hero * (1 - y * 0.24) +
      burst * p.a * h * 0.35
    const u = scattered ? (i * 323.17 + w * 0.025 * Math.sin(p.angle + t * 0.25) + w) % w : dx
    const v = scattered ? (i * i * 2.87 + h * 0.04 * Math.cos(p.angle + t * 0.29) + h) % h : dy
    const s = scattered
      ? 4 + (w < 761 ? 10 : 14) * (0.5 + p.a) ** 3
      : Math.max(2, radius * (0.026 + 0.003 * hero)) * (1 + 0.6 * p.c + 0.39 * front) * (i % 53 === 0 ? 2 : 1)
    c.globalAlpha = scattered
      ? 0.1 + 0.1 * p.c
      : Math.min(1, brightness * (0.77 + front * 0.34 + 0.18 * Math.sin(t * 2 + p.angle)))
    c.drawImage(sprites[tone(i, y, front, t)], u - s / 2, v - s / 2, s, s)
  }
}
function loop(now: number) {
  frame = 0
  if (document.hidden) return
  if (needsDraw || now - previous > 32) {
    if (!props.still) elapsed += Math.min(60, now - previous) / 1000
    previous = now
    draw()
    needsDraw = false
  }
  if (!props.still) frame = requestAnimationFrame(loop)
}
function requestDraw() {
  needsDraw = true
  if (!frame) frame = requestAnimationFrame(loop)
}
function drag(x: number, y: number) {
  pointerX = x
  pointerY = y
  requestDraw()
}
function splash() {
  if (!props.still) splashes = [...splashes.slice(-5), elapsed]
}
defineExpose({ drag, splash })
watch(
  () => props.chapters,
  () => nextTick(measure),
)
watch(() => props.still, requestDraw)
onMounted(() => {
  const surface = node.value!
  c = surface.getContext('2d')
  sprites = sparks(surface)
  resize = new ResizeObserver(measure)
  resize.observe(document.querySelector('main')!)
  window.addEventListener('scroll', requestDraw, { passive: true })
  window.addEventListener('resize', measure)
  document.addEventListener('visibilitychange', requestDraw)
  measure()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  resize.disconnect()
  window.removeEventListener('scroll', requestDraw)
  window.removeEventListener('resize', measure)
  document.removeEventListener('visibilitychange', requestDraw)
})
</script>
<template><canvas class="star-field" ref="node" aria-hidden="true"></canvas></template>
