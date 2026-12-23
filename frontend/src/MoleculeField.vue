<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, nextTick } from 'vue'
import { sparks } from './constellation'
const props = defineProps<{ still: boolean; paused: boolean }>()
const emit = defineEmits<{ burst: [] }>()
const mobile = ref(innerWidth <= 760)
const desktop = [
  [7, 24],
  [33, 16],
  [51, 29],
  [91, 25],
  [95, 52],
  [53, 61],
  [43, 78],
  [7, 67],
  [25, 84],
  [82, 78],
  [56, 15],
  [4, 45],
]
const portrait = [
  [13, 32],
  [83, 35],
  [8, 51],
  [90, 57],
  [11, 67],
  [86, 76],
  [20, 59],
]
type Molecule = { id: number; x: number; y: number; scale: number; angle: number }
let serial = 0
const base = computed(() => (mobile.value ? portrait : desktop))
function seeds() {
  return base.value.map(([x, y], i) => ({
    id: ++serial,
    x,
    y,
    scale: [1, 0.64, 0.84, 1.07, 0.65, 0.9, 0.77][i % 7],
    angle: ((i * 71) % 140) - 70,
  }))
}
const beads = ref(seeds())
const count = ref(0)
const stage = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()
const celebrating = ref(false)
const limit = 8
let keyboard = false
let frame = 0,
  timer = 0
function reset() {
  cancelAnimationFrame(frame)
  clearTimeout(timer)
  celebrating.value = false
  count.value = 0
  beads.value = seeds()
  if (keyboard && !props.paused)
    nextTick(() => stage.value?.querySelector('button')?.focus({ preventScroll: true }))
  keyboard = false
}
function resize() {
  mobile.value = innerWidth <= 760
}
watch(mobile, reset)
watch(
  () => props.paused,
  (paused) => {
    if (paused && celebrating.value) reset()
  },
)
watch(
  () => props.still,
  () => {
    if (celebrating.value) reset()
  },
)
onMounted(() => window.addEventListener('resize', resize))
onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  cancelAnimationFrame(frame)
  clearTimeout(timer)
})
function divide(m: Molecule, event: MouseEvent) {
  if (celebrating.value || props.paused || !stage.value) return
  keyboard = event.detail === 0
  const { clientWidth: w, clientHeight: h } = stage.value
  // Try several split directions. Keep the two daughters clear of the title and controls.
  const open = (x: number, y: number) =>
    mobile.value
      ? y > 28 && y < 81 && (y < 70 || x < 19 || x > 81)
      : y > 13 && y < 87 && (x < 7 || x > 46 || y < 20 || y > 77)
  let best = -Infinity,
    pair: Molecule[] = []
  const siblings = beads.value.filter((b) => b !== m)
  for (let k = 0; k < 16; k++) {
    const a = m.id * 1.35 + k * 0.81
    const distance = 26 + k * 1.6
    const children = [-1, 1].map((sign, i) => ({
      id: serial + 1 + i,
      angle: m.angle + sign * 39,
      scale: Math.max(0.62, m.scale * 0.88),
      x: Math.min(100 - 2300 / w, Math.max(2300 / w, m.x + (sign * Math.cos(a) * distance * 100) / w)),
      y: Math.min(85, Math.max(13, m.y + (sign * Math.sin(a) * distance * 100) / h)),
    }))
    const space = (a: Molecule, b: Molecule) => Math.hypot(((a.x - b.x) * w) / 100, ((a.y - b.y) * h) / 100)
    let score =
      Math.min(
        65,
        space(children[0], children[1]),
        ...children.flatMap((child) => siblings.map((s) => space(s, child))),
      ) -
      k * 0.6
    if (children.some((c) => !open(c.x, c.y))) score -= 1000
    if (score > best) {
      best = score
      pair = children
    }
  }
  serial += 2
  const i = beads.value.indexOf(m)
  beads.value.splice(i, 1, ...pair)
  count.value++
  if (count.value === limit) {
    celebrating.value = true
    emit('burst')
    nextTick(celebrate)
  } else
    nextTick(() => {
      const nodes = stage.value?.querySelectorAll('button')
      if (keyboard) nodes?.[i]?.focus({ preventScroll: true })
      if (props.still) return
      pair.forEach((c, j) =>
        nodes?.[i + j]?.animate(
          [
            {
              transform:
                'translate(' + ((m.x - c.x) * w) / 100 + 'px,' + ((m.y - c.y) * h) / 100 + 'px) scale(.81)',
            },
            { transform: 'translate(0) scale(1)' },
          ],
          { duration: 560, easing: 'cubic-bezier(.22,.72,.26,1)' },
        ),
      )
    })
}
function celebrate() {
  const surface = canvas.value
  if (!surface) return
  timer = window.setTimeout(reset, props.still ? 3000 : 7100)
  const ctx = surface.getContext('2d')
  if (!ctx || props.still) return
  const dpr = Math.min(devicePixelRatio, 2)
  const w = surface.clientWidth,
    h = surface.clientHeight
  surface.width = w * dpr
  surface.height = h * dpr
  ctx.scale(dpr, dpr)
  const palette = sparks(surface)
  const mask = document.createElement('canvas')
  mask.width = 460
  mask.height = 160
  const pen = mask.getContext('2d')!
  pen.font = '750 154px Manrope, sans-serif'
  pen.textAlign = 'center'
  pen.fillText('2026', 230, 133, 444)
  const pixels = pen.getImageData(0, 0, 460, 160).data
  const scale = Math.min((w * 0.85) / 460, (h * 0.38) / 160, 1.4)
  const dots: {
    x: number
    y: number
    tx: number
    ty: number
    vx: number
    vy: number
    r: number
    delay: number
    ink: HTMLCanvasElement
  }[] = []
  for (let y = 1; y < 160; y += 4)
    for (let x = 1; x < 460; x += 4) {
      if (pixels[(x + y * 460) * 4 + 3] < 128) continue
      const i = dots.length
      const start = beads.value[i % beads.value.length]
      const a = i * 2.4
      dots.push({
        x: (w * start.x) / 100,
        y: (h * start.y) / 100,
        tx: w / 2 + (x - 230) * scale,
        ty: h * 0.46 + (y - 80) * scale,
        vx: Math.sin(a) * w * 0.38,
        vy: -h * (0.12 + 0.3 * Math.cos(a)),
        r: (4.3 + 1.4 * Math.cos(8 * a)) * scale,
        delay: (0.37 * (i % 37)) / 37,
        ink: palette[((i * 11) % 23) % 6],
      })
    }
  // Stagger the front and back curtains, with a short ripple at each impact.
  const rainColor = getComputedStyle(surface).getPropertyValue('--current')
  const rain = Array.from({ length: Math.max(104, Math.ceil(w / 4)) }, (_, i) => ({
    x: ((i * 0.618034) % 1) * (w + 90),
    period: 0.56 + (i % 13) * 0.043,
    phase: (i * 0.2718) % 1,
    depth: 0.28 + 0.72 * ((i * 0.741) % 1),
    floor: h * (0.75 + 0.23 * ((i * 0.3927) % 1)),
  }))
  const startTime = performance.now()
  function paint(now: number) {
    const t = (now - startTime) / 1000
    if (!ctx || !celebrating.value) return
    ctx.clearRect(0, 0, w, h)
    const strength = Math.max(0, Math.min(1, (t - 0.38) / 1.4, (7 - t) / 1.1))
    if (strength) {
      ctx.save()
      ctx.lineCap = 'round'
      ctx.strokeStyle = rainColor
      ctx.fillStyle = rainColor
      for (const drop of rain) {
        const age = ((t - 0.38) / drop.period + drop.phase) % 1
        const f = Math.min(1, age / 0.73)
        const x = drop.x - 78 * f
        const y = drop.floor * f * (0.48 + 0.52 * f)
        ctx.lineWidth = 0.65 + drop.depth * 1.5
        ctx.globalAlpha = strength * drop.depth * 0.55
        ctx.beginPath()
        if (age < 0.73) {
          const tail = 11 + 28 * drop.depth
          ctx.moveTo(x + (78 * tail) / drop.floor, y - tail)
          ctx.lineTo(x, y)
          if (drop.depth > 0.69) {
            ctx.stroke()
            ctx.beginPath()
            ctx.ellipse(x, y, drop.depth * 1.9, drop.depth * 3.7, 0.12, 0, Math.PI * 2)
            ctx.fill()
            continue
          }
        } else {
          const impact = (age - 0.73) / 0.27
          ctx.globalAlpha *= 1 - impact
          const size = (2 + impact * 27) * drop.depth
          ctx.ellipse(x, y, size, size * 0.24, 0, 0, Math.PI * 2)
          for (const sign of [-1, 1]) {
            ctx.moveTo(x + sign * size * 0.6, y - 10 * Math.sin(impact * Math.PI))
            ctx.lineTo(x + sign * size * 0.6 + sign, y - 10 * Math.sin(impact * Math.PI) - 2)
          }
        }
        ctx.stroke()
      }
      ctx.restore()
    }
    for (const d of dots) {
      const f = Math.min(1, Math.max(0, (t - d.delay) / 1.08))
      const blend = f * f * (3 - 2 * f),
        arc = Math.sin(f * Math.PI)
      const fly = Math.max(0, t - 2.38 - d.delay)
      const x = d.x + (d.tx - d.x) * blend + d.vx * (arc * 0.44 + fly)
      const y =
        d.y +
        (d.ty - d.y) * blend +
        d.vy * (arc + fly) +
        fly * fly * h * 0.85 +
        scale * Math.sin(x * 0.017 + t * 4)
      ctx.drawImage(d.ink, x, y, d.r, d.r)
    }
    frame = requestAnimationFrame(paint)
  }
  frame = requestAnimationFrame(paint)
}
</script>
<template>
  <div ref="stage" class="molecules" :class="{ paused, celebrating }" aria-label="水分子" role="group">
    <button
      v-for="(m, index) in beads"
      :key="m.id"
      :style="{
        left: m.x + '%',
        top: m.y + '%',
        '--turn': m.angle + 'deg',
        '--size-factor': m.scale,
        '--phase': -(m.id * 1.46) + 's',
      }"
      :aria-label="'分裂水分子，已分裂 ' + count + ' 次'"
      :tabindex="celebrating || index > 0 ? -1 : 0"
      @click.stop="divide(m, $event)"
    >
      <span><i></i></span>
    </button>
    <div v-if="celebrating" class="shower-surprise" role="status">
      <canvas ref="canvas" aria-hidden="true"></canvas>
      <strong v-if="still">2026</strong>
      <p>小小一滴，也能下场雨。</p>
    </div>
  </div>
</template>
<style scoped>
.molecules {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
}
.molecules button {
  position: absolute;
  translate: -50% -50%;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  pointer-events: auto;
  touch-action: pan-y;
}
.molecules button span {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  animation: drift 6s ease-in-out var(--phase) infinite;
  pointer-events: none;
}
.molecules .shower-surprise,
.molecules.celebrating button {
  pointer-events: none;
}
.molecules.celebrating button {
  opacity: 0;
}
.molecules.paused button span,
.molecules button:is(:hover, :focus-visible) span {
  animation-play-state: paused;
}
.molecules i,
.molecules i:before,
.molecules i:after {
  display: block;
  border-radius: 50%;
  background:
    radial-gradient(circle at 33% 24%, var(--white) 0 7%, transparent 13%),
    radial-gradient(circle at 54% 65%, var(--white), var(--glint) 42%, var(--blue) 74%);
  box-shadow:
    inset 0 0 2px var(--white),
    0 3px 8px var(--dust);
}
.molecules i {
  position: relative;
  width: 21px;
  height: 21px;
  rotate: var(--turn);
  scale: var(--size-factor);
  opacity: 0.76;
  transition:
    scale 0.32s var(--ease),
    rotate 0.44s var(--ease),
    opacity 0.22s;
}
.molecules i:before,
.molecules i:after {
  content: '';
  position: absolute;
  top: -5px;
  width: 12px;
  height: 12px;
  left: -6px;
  background: radial-gradient(circle at 32% 26%, var(--white) 14%, var(--glow) 32%, var(--tide) 84%);
}
.molecules i:after {
  left: auto;
  right: -6px;
}
.molecules button:is(:hover, :focus-visible) i {
  opacity: 1;
  scale: calc(var(--size-factor) * 1.05);
  rotate: calc(var(--turn) + 14deg);
}
.shower-surprise {
  position: absolute;
  left: var(--cx);
  top: 12%;
  translate: -50% 0;
  width: min(50vw, 800px);
  height: 75%;
  background: radial-gradient(ellipse at center, var(--white), transparent 70%);
  animation: rain 7.08s ease both;
  display: grid;
  place-items: center;
}
.shower-surprise canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.shower-surprise p {
  position: absolute;
  top: 68%;
  text-shadow:
    0 0 12px white,
    0 0 5px white,
    0 0 8px white;
  font: 680 clamp(18px, 2.3vw, 32px) / 1.4 var(--font-display);
  animation: rain 6.14s 0.54s ease both;
  color: var(--dark);
}
.shower-surprise strong {
  font: 700 min(15vw, 16dvh) / 1 var(--font-number);
  color: var(--blue);
}
@media (max-width: 760px) {
  .shower-surprise {
    top: 31%;
    width: 100%;
    height: 38%;
  }
}
@media (max-width: 760px) and (max-height: 710px) {
  .shower-surprise {
    top: 34%;
    height: 30%;
  }
}
@keyframes rain {
  0%,
  100% {
    opacity: 0;
  }
  18%,
  79% {
    opacity: 1;
  }
}
@keyframes drift {
  0%,
  100% {
    transform: translate(-3px, 7px);
  }
  50% {
    transform: translate(4px, -9px);
  }
}
@media (max-width: 760px) {
  .molecules i {
    width: 18px;
    height: 18px;
  }
  .molecules i:before,
  .molecules i:after {
    width: 10px;
    height: 10px;
  }
}
</style>
