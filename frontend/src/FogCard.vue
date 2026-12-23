<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import type { Report } from './stores/waterprint'
import { drawRipple, rippleMonths, turn } from './ripple'
const props = defineProps<{ months: Report['monthStats']; revealed: boolean }>()
const art = ref<HTMLCanvasElement>()
const counts = rippleMonths(props.months)
const month = ref(counts.indexOf(Math.max(...counts)))
function paint() {
  const node = art.value
  const c = node?.getContext('2d')
  if (!node || !c) return
  c.setTransform(2, 0, 0, 2, 600, 600)
  drawRipple(c, props.months, getComputedStyle(node), month.value)
}
function choose(e: PointerEvent) {
  const node = art.value
  if (!props.revealed || !node || !e.isPrimary) return
  if (e.type === 'pointerdown') node.setPointerCapture(e.pointerId)
  if (!node.hasPointerCapture(e.pointerId) && e.pointerType !== 'mouse') return
  const box = node.getBoundingClientRect()
  const x = e.clientX - box.left - box.width * 0.5
  const y = e.clientY - box.top - box.height * 0.5
  if (Math.hypot(x, y) > box.width * 0.15)
    month.value = (12 + Math.round((Math.atan2(x, -y) * 12) / turn)) % 12
}
function key(e: KeyboardEvent) {
  const to: Record<string, number> = {
    ArrowLeft: month.value - 1,
    ArrowDown: month.value - 1,
    ArrowRight: month.value + 1,
    ArrowUp: month.value + 1,
    Home: 0,
    End: 11,
  }
  if (!(e.key in to)) return
  e.preventDefault()
  month.value = (12 + to[e.key]) % 12
}
onMounted(() => {
  paint()
  document.fonts.ready.then(paint)
})
watch(month, paint)
const emit = defineEmits<{ reveal: [] }>()
const layer = ref<HTMLCanvasElement>()
let last: [number, number] | undefined
let lastSample = 0
const percent = ref(0)
function finish(e: PointerEvent) {
  if (!e.isPrimary || !layer.value?.hasPointerCapture(e.pointerId)) return
  last = undefined
  measure(layer.value)
  if (percent.value === 100) emit('reveal')
}

watch(
  layer,
  (node) => {
    if (!node) return
    last = undefined
    lastSample = 0
    percent.value = 0
    const c = node.getContext('2d', { willReadFrequently: true })
    if (!c) {
      emit('reveal')
      return
    }
    const styles = getComputedStyle(node)
    const color = (name: string) => styles.getPropertyValue('--' + name).trim()
    const mist = c.createLinearGradient(0, 0, 600, 610)
    mist.addColorStop(0, color('fog-top'))
    mist.addColorStop(0.52, color('fog-mid'))
    mist.addColorStop(1, color('fog-base'))
    c.fillStyle = mist
    c.fillRect(0, 0, 600, 610)
    let seed = 26
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < 800; i++) {
      const x = random() * 600,
        y = random() * 610
      const radius = 1 + random() ** 7 * 18
      if (Math.hypot(x - 300, y - 305) < 130) continue
      const bead = c.createRadialGradient(x - radius * 0.32, y - radius * 0.5, 0, x, y, radius)
      bead.addColorStop(0, color('foam'))
      bead.addColorStop(0.32, color('glass'))
      bead.addColorStop(0.8, color('dark'))
      bead.addColorStop(1, color('white'))
      c.globalAlpha = 0.2 + random() * 0.5
      c.fillStyle = bead
      c.beginPath()
      c.arc(x, y, radius, 0, turn)
      c.fill()
    }
    c.globalAlpha = 1
    c.strokeStyle = color('white')
    c.lineCap = 'round'
    c.lineWidth = 10
    c.beginPath()
    c.moveTo(217, 294)
    c.bezierCurveTo(240, 225, 423, 200, 365, 244)
    c.bezierCurveTo(339, 266, 151, 345, 295, 304)
    c.bezierCurveTo(401, 273, 429, 295, 361, 319)
    c.stroke()
    c.fillStyle = color('white')
    c.textAlign = 'center'
    c.font = '500 30px ' + color('font-body')
    c.fillText('轻拭', 300, 399)
    c.globalCompositeOperation = 'destination-out'
    c.lineWidth = 92
    c.lineCap = 'round'
  },
  { flush: 'post' },
)

function wipe(event: PointerEvent) {
  const node = layer.value
  if (!node || !event.isPrimary) return
  if (event.type === 'pointerdown' && event.button === 0) {
    node.setPointerCapture(event.pointerId)
    last = undefined
  }
  if (!node.hasPointerCapture(event.pointerId)) return
  const c = node.getContext('2d')
  if (!c) return
  // offsetX/Y are in the canvas's own axes, even when the photo is tilted.
  const x = (event.offsetX * node.width) / node.clientWidth
  const y = (event.offsetY * node.height) / node.clientHeight
  const [a, b] = last ?? [x, y]
  c.beginPath()
  c.moveTo(a, b)
  c.lineTo(x, y)
  c.stroke()
  last = [x, y]
  if (performance.now() - lastSample > 95) measure(node)
}

// Read the actual alpha inside the circular clip. Ignore only the antialiased outer rim.
function measure(node: HTMLCanvasElement) {
  lastSample = performance.now()
  const ctx = node.getContext('2d')
  if (!ctx) return
  const { width: w, height: h } = node
  const pixels = ctx.getImageData(0, 0, w, h).data
  let total = 0,
    remaining = 0
  for (let y = 0; y < h; y++) {
    const radius = (w / 2) * Math.sqrt(Math.max(0, 0.995 ** 2 - (((y + 0.5) * 2) / h - 1) ** 2))
    for (let x = Math.ceil(w / 2 - radius); x < w / 2 + radius; x++) {
      total++
      if (pixels[(y * w + x) * 4 + 3] > 24) remaining++
    }
  }
  percent.value = remaining ? Math.min(99, Math.floor((100 * (total - remaining)) / total)) : 100
}
</script>

<template>
  <figure class="ripple-collection" data-stars="orbit" data-brightness="0">
    <div class="ripple-print">
      <canvas
        ref="art"
        width="1200"
        height="1200"
        :aria-hidden="!revealed"
        :tabindex="revealed ? 0 : -1"
        role="slider"
        aria-label="按月份查看水纹"
        aria-valuemin="1"
        aria-valuemax="12"
        :aria-valuenow="month + 1"
        :aria-valuetext="month + 1 + ' 月，用水 ' + counts[month] + ' 次'"
        @pointerdown="choose"
        @pointermove="choose"
        @keydown="key"
      />
      <canvas
        v-if="!revealed"
        ref="layer"
        width="600"
        height="610"
        aria-hidden="true"
        @pointerdown="wipe"
        @pointermove="wipe"
        @pointerup="finish"
        @lostpointercapture="last = undefined"
        @pointercancel="last = undefined"
      ></canvas>
    </div>
    <figcaption v-if="!revealed">
      <strong>{{ percent ? '已擦去 ' + percent + '%' : '按住拖动，擦去水雾' }}</strong>
    </figcaption>
    <figcaption v-if="revealed">
      <strong>{{ month + 1 }} 月　{{ counts[month] ? counts[month] + ' 次用水' : '暂无记录' }}</strong>
    </figcaption>
  </figure>
</template>
