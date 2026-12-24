<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { averageYuan, formatYuan, type Receipt, type Report } from '../report/annual'
import { drawReceipt, loadReceiptArt } from '../report/receipt'
import { createReceiptModel } from '../effects/receiptModel'
import Icon from '../shared/Icon.vue'

const props = defineProps<{ bill: Receipt; months: Report['monthStats']; active: boolean; still: boolean }>()
const emit = defineEmits<{ ready: [paper: HTMLCanvasElement]; error: [] }>()
const front = ref<HTMLCanvasElement>()
const back = ref<HTMLCanvasElement>()
const surface = ref<HTMLCanvasElement>()
const target = ref<HTMLButtonElement>()
const viewer = ref<HTMLDialogElement>()
const expanded = ref(false)
const ready = ref(false)
const built = ref(false)
const reverse = ref(false)
const dragging = ref(false)
const label = computed(() => {
  const b = props.bill
  return reverse.value
    ? props.months.map((m) => m.month + ' 月 ' + m.count + ' 次').join('，')
    : b.year +
        ' 年，' +
        b.months +
        ' 个月有记录，' +
        b.days +
        ' 个用水日，' +
        b.count +
        ' 笔账单，合计 ' +
        formatYuan(b.amount) +
        ' 元，平均每笔约 ' +
        averageYuan(b.amount, b.count) +
        ' 元。'
})

let model: ReturnType<typeof createReceiptModel>
let frame = 0
const half = Math.PI
let x = 0,
  y = 0,
  goalX = 0,
  goalY = 0
let drag:
  | {
      pointer: number
      startX: number
      startY: number
      x: number
      y: number
      size: number
      horizontal?: boolean
    }
  | undefined
let moved = false
function paint() {
  const pitch = x + (props.still ? 0 : 0.045)
  const yaw = y - (props.still ? 0 : 0.085)
  const upside = Math.cos(pitch) < 0
  reverse.value = Math.cos(pitch) * Math.cos(yaw) < 0
  if (model) {
    const flex = 0.082 * Math.sin(x) + 0.055 * Math.sin(y)
    model.draw(pitch, yaw, flex)
  } else if (front.value && back.value) {
    const turn = 'perspective(900px) rotateX(' + pitch + 'rad) rotateY(' + yaw + 'rad)'
    const correct = upside ? ' rotateZ(180deg)' : ''
    front.value.style.transform = turn + correct
    back.value.style.transform = turn + correct + ' rotateY(180deg)'
  }
}
function settle(toX: number, toY: number) {
  cancelAnimationFrame(frame)
  goalX = toX
  goalY = toY
  const fromX = x,
    fromY = y,
    start = performance.now()
  const duration =
    props.still || !props.active
      ? 0
      : Math.min(560, 210 + 115 * Math.max(Math.abs(toX - x), Math.abs(toY - y)))
  function turn(now: number) {
    const t = duration ? Math.min(1, Math.max(0, (now - start) / duration)) : 1
    const eased = t * t * (3 - 2 * t)
    x = fromX + (toX - fromX) * eased
    y = fromY + (toY - fromY) * eased
    paint()
    if (t < 1) frame = requestAnimationFrame(turn)
  }
  turn(start)
}
function begin(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0 || drag) return
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  moved = false
  drag = { pointer: e.pointerId, startX: e.clientX, startY: e.clientY, x, y, size: el.clientWidth }
}
function move(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointer) return
  const dx = e.clientX - drag.startX,
    dy = e.clientY - drag.startY
  if (!moved && Math.hypot(dx, dy) < 5) return
  if (!moved) {
    cancelAnimationFrame(frame)
    drag.x = x
    drag.y = y
    drag.horizontal = Math.abs(dx) >= Math.abs(dy)
    dragging.value = moved = true
  }
  // Rotate about the dominant axis. Keep the cross-axis tilt small so the corners stay in the stage.
  const { horizontal, size } = drag
  const angle = (d: number, limit: number) => Math.max(-limit, Math.min(limit, (d * half) / (size * 0.66)))
  x = drag.x - angle(dy, horizontal ? 0.14 : half)
  y = drag.y + angle(dx, horizontal ? half : 0.14)
  paint()
}
function finish(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.pointer) return
  drag = undefined
  dragging.value = false
  if (moved) settle(Math.round(x / half) * half, Math.round(y / half) * half)
}
function flip(direction = 1, vertical = false) {
  if (dragging.value) return
  // Ignore repeated taps during a turn instead of accelerating through several full revolutions.
  if (Math.abs(x - goalX) + Math.abs(y - goalY) > 0.1) return
  settle(goalX + (vertical ? direction * half : 0), goalY + (vertical ? 0 : direction * half))
}
function tap(e: MouseEvent) {
  if (!e.detail || !moved) flip()
}
function key(e: KeyboardEvent) {
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
  e.preventDefault()
  if (!e.repeat)
    flip(
      e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 1,
      e.key === 'ArrowUp' || e.key === 'ArrowDown',
    )
}
async function enlarge() {
  expanded.value = true
  await nextTick()
  viewer.value?.showModal()
  target.value?.focus({ preventScroll: true })
  paint()
}
function fallback() {
  model?.dispose()
  model = undefined
  built.value = false
  paint()
}
function prepare() {
  if (!ready.value || !props.active || document.hidden || !surface.value || !front.value || !back.value) return
  try {
    model ??= createReceiptModel(surface.value, front.value, back.value)
    paint()
    built.value = !!model
  } catch {
    fallback()
  }
}
watch(expanded, prepare, { flush: 'post' })
watch(built, (visible) => {
  if (visible) paint()
}, { flush: 'post' })
watch(
  () => props.active,
  (visible) => {
    if (visible) prepare()
    else {
      viewer.value?.close()
      drag = undefined
      dragging.value = false
      settle(goalX, goalY)
    }
  },
  { flush: 'post' },
)
watch(
  () => props.still,
  () => settle(goalX, goalY),
)
let previewTimer = 0
function printPaper(art?: Awaited<ReturnType<typeof loadReceiptArt>>) {
  if (!front.value || !back.value) return
  try {
    drawReceipt(front.value, props.bill, art)
    drawReceipt(back.value, props.bill, art, props.months)
    if (model) fallback()
    ready.value = true
    emit('ready', front.value)
    paint()
    prepare()
  } catch {
    emit('error')
  }
}
onMounted(async () => {
  document.addEventListener('visibilitychange', prepare)
  window.addEventListener('pageshow', prepare)
  previewTimer = window.setTimeout(printPaper, 350)
  const art = await loadReceiptArt().catch(() => undefined)
  clearTimeout(previewTimer)
  printPaper(art)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', prepare)
  window.removeEventListener('pageshow', prepare)
  clearTimeout(previewTimer)
  cancelAnimationFrame(frame)
  model?.dispose()
})
</script>

<template>
  <figure class="bill-paper" :class="{ expanded }" data-stars="stream" data-brightness="0">
    <dialog
      ref="viewer"
      class="paper-viewer"
      aria-label="放大查看小票"
      @close="expanded = false"
      @click.self="viewer?.close()"
    >
      <button type="button" class="round close" aria-label="关闭小票" @click="viewer?.close()">
        <Icon name="close" />
      </button>
    </dialog>
    <Teleport :to="viewer || 'body'" :disabled="!expanded">
      <div class="paper-stage">
        <button
          ref="target"
          type="button"
          class="paper-turn"
          :class="{ dragging }"
          :disabled="!ready"
          :aria-label="reverse ? '小票背面，点击翻到正面' : '小票正面，点击翻到背面'"
          aria-describedby="ticket-info"
          @pointerdown="begin"
          @pointermove="move"
          @touchmove.prevent
          @pointerup="finish"
          @pointercancel="finish"
          @lostpointercapture="finish"
          @click="tap"
          @keydown="key"
        >
          <canvas
            v-show="built"
            ref="surface"
            width="864"
            height="1152"
            aria-hidden="true"
            @webglcontextlost.prevent="fallback"
            @webglcontextrestored="prepare"
          ></canvas>
          <canvas v-show="!built" ref="front" class="face" aria-hidden="true"></canvas>
          <canvas v-show="!built" ref="back" class="face reverse" aria-hidden="true"></canvas>
          <span v-if="!ready" class="paper-preview">热水小票<br />¥{{ formatYuan(bill.amount) }}</span>
        </button>
        <span id="ticket-info" hidden>{{ label }} 拖动或按方向键翻转。</span>
        <div class="paper-tools">
          <button type="button" @click="flip()">
            <Icon name="turn" />{{ reverse ? '翻到正面' : '翻到背面' }}
          </button>
          <button v-if="!expanded" type="button" aria-haspopup="dialog" @click="enlarge">
            <Icon name="expand" />放大查看
          </button>
          <span v-else>上下左右拖动旋转</span>
        </div>
      </div>
    </Teleport>
  </figure>
</template>

<style scoped>
.bill-paper {
  margin: 0;
  justify-self: center;
  width: min(100%, 49dvh, 464px);
}
.bill-paper.expanded::before {
  content: '';
  display: block;
  aspect-ratio: 3/4;
  margin-bottom: 44px;
}
.paper-stage {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  justify-items: center;
}
.paper-turn {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 3/4;
  touch-action: none;
  user-select: none;
  cursor: grab;
  rotate: 2deg;
  filter: drop-shadow(0 12px 16px #156abb26);
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
}
.paper-turn:focus-visible {
  outline: 2px solid var(--current);
  outline-offset: -5px;
  border-radius: 18px;
}
.paper-turn:disabled {
  background: transparent;
}
.paper-preview {
  position: absolute;
  inset: 5%;
  display: grid;
  place-content: center;
  background: var(--white);
  color: var(--blue);
  font-size: clamp(16px, 2vw, 26px);
}
.paper-turn.dragging {
  cursor: grabbing;
}
.paper-turn canvas {
  width: 100%;
  height: 100%;
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.face {
  backface-visibility: hidden;
}
.reverse {
  transform: rotateY(180deg);
}
.paper-tools {
  display: flex;
  align-items: center;
  color: var(--muted);
  font-size: 13px;
  line-height: 1;
  gap: 10px;
  white-space: nowrap;
}
.paper-tools button {
  font-size: inherit;
  gap: 5px;
  min-height: 40px;
  padding-inline: 10px;
  border-radius: var(--pill);
}
.paper-tools button:hover {
  color: var(--blue);
  background: var(--foam);
}
.paper-tools .icon {
  width: 17px;
  height: 17px;
  color: var(--blue);
}
.paper-viewer {
  width: min(96vw, 600px, max(236px, (97dvh - 72px) * 0.75));
  max-width: 96vw;
  max-height: 97dvh;
  padding: 46px 12px 8px;
  background: linear-gradient(150deg, var(--white), var(--sky));
}
.paper-viewer .close :deep(svg) {
  pointer-events: none;
}
.paper-viewer .close {
  z-index: 1;
  top: 7px;
  right: 9px;
}
.paper-viewer .paper-turn {
  rotate: 0deg;
}
@media (max-width: 760px) {
  .bill-paper {
    width: min(72vw, 30dvh);
  }
  .bill-paper.expanded::before {
    margin-bottom: 40px;
  }
  .paper-tools {
    gap: 4px;
    font-size: 12px;
  }
  .paper-stage {
    gap: 0;
  }
}
</style>
