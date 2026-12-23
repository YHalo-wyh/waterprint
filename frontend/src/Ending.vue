<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue'
import type { Report } from './report'
import { portraits, waterBuddy } from './buddy'
const props = defineProps<{ active: boolean; still: boolean; report: Report }>()
const turns = ref(0)
const stages = [
  '点点水滴，陪它走过四季',
  '春天，第一片新叶冒了头',
  '夏天，跳进一池清凉',
  '秋天，捡到一片金色的信',
  '冬天，把一朵雪花寄给明年',
]
const colors = ['#0078df', '#0f9c76', '#008ad0', '#d47b16', '#4e6dcd']
const shapes = [
  '',
  'M0 10Q-18 -8 10 -11Q18 12 0 10M0 10L6 -4',
  'M0 -13Q-18 7 0 11Q18 7 0 -13',
  'M0 -12L4 -3L12 -4L9 3L11 7L1 8L0 14L-1 8L-11 7L-9 3L-12 -4L-4 -3Z',
  'M0 -14V14M-12 -7L12 7M12 -7L-12 7M-4 -10L0 -6L4 -10M-4 10L0 6L4 10',
]
const count = computed(() =>
  props.report.monthStats
    .filter(({ month }) => Math.floor(((month + 9) % 12) / 3) + 1 === turns.value)
    .reduce((n, m) => n + m.count, 0),
)
type Flake = { id: number; season: number; left: number; duration: number; width: number; wind: number }
const particles = ref<Flake[]>([])
let serial = 0,
  interval = 0
function spawn() {
  const s = turns.value
  if (!s || document.hidden || particles.value.length >= 64) return
  particles.value.push({
    id: ++serial,
    season: s,
    left: Math.random() * 100,
    width: 12 + Math.random() * 17,
    duration: s === 2 ? 1.9 + Math.random() * 0.9 : 3.5 + Math.random() * 2.3,
    wind: s === 2 ? -4 : (Math.random() - 0.5) * 19,
  })
}
function finish(id: number) {
  particles.value = particles.value.filter((p) => p.id !== id)
}
function next() {
  turns.value = (turns.value % 4) + 1
  if (props.active && !props.still) spawn()
}
watch(
  () => props.active && !props.still && !!turns.value,
  (running) => {
    clearInterval(interval)
    if (running) interval = window.setInterval(spawn, 135)
    else particles.value = []
  },
)
watch(
  () => props.active,
  (active) => {
    if (!active) turns.value = 0
  },
)
onUnmounted(() => clearInterval(interval))
</script>
<template>
  <div class="weather" aria-hidden="true">
    <svg
      v-for="p in particles"
      :key="p.id"
      :data-season="p.season"
      @animationend="finish(p.id)"
      viewBox="-16 -16 32 32"
      :style="{
        left: p.left + '%',
        width: p.width + 'px',
        animationDuration: p.duration + 's',
        '--wind': p.wind + 'vw',
        color: colors[p.season],
      }"
    >
      <path
        :d="shapes[p.season]"
        :fill="p.season === 4 ? 'none' : 'currentColor'"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  </div>
  <button
    class="season-button"
    @click="next"
    :style="{ '--accent': colors[turns] }"
    aria-label="点点水滴，切换四季"
  >
    <span class="dock">
      <span class="ripples" aria-hidden="true"></span>
      <img :src="turns ? portraits[waterBuddy(report).index] : '/art/pearl.webp'" alt="" />
    </span>
    <span class="season-caption" aria-live="polite"
      >{{ stages[turns]
      }}<small v-if="turns"
        >{{ count ? '这一季，留下 ' + count + ' 笔水迹' : '这一季，留一页空白' }} · 点我去下一季</small
      ></span
    >
  </button>
</template>
<style scoped>
.weather {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 100vw;
  height: 100dvh;
  pointer-events: none;
  z-index: -1;
  overflow: hidden;
}
.weather svg {
  position: absolute;
  top: -35px;
  opacity: 0;
  animation: seasonFall linear both;
}
.season-button small {
  display: block;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.45;
}
@keyframes seasonFall {
  0% {
    transform: translate(0, 0);
    opacity: 0;
  }
  12% {
    opacity: 0.56;
  }
  50% {
    transform: translate(calc(var(--wind) * -0.6), 46dvh) rotate(77deg);
  }
  85% {
    opacity: 0.42;
  }
  100% {
    transform: translate(var(--wind), 107dvh) rotate(192deg);
    opacity: 0;
  }
}
.season-button {
  position: relative;
  flex-direction: column;
  gap: 5px;
  color: var(--accent);
  font-size: 14px;
}
.season-caption {
  display: grid;
  align-content: center;
  min-height: 42px;
}
.dock {
  position: relative;
  display: grid;
  place-items: center;
  width: min(13.5dvh, 124px);
  aspect-ratio: 1;
  isolation: isolate;
}
.dock img {
  width: 100%;
  aspect-ratio: 1;
  animation:
    hop 0.62s ease-out both,
    water-float 4s ease-in-out 0.62s infinite;
}
.ripples {
  position: absolute;
  z-index: -1;
  top: 89%;
  left: 50%;
  width: min(215%, 60vw);
  aspect-ratio: 7;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.ripples::before,
.ripples::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 1px solid color-mix(in srgb, var(--accent) 58%, transparent);
  border-radius: 50%;
  animation: pool 4s ease-out infinite;
}
.ripples::after {
  animation-delay: -2s;
  transform: scale(0.65);
}
@keyframes pool {
  0% {
    transform: scale(0.28);
    opacity: 0;
  }
  22% {
    opacity: 0.8;
  }
  100% {
    transform: scale(1.12);
    opacity: 0;
  }
}
:global(.still .ripples::before),
:global(.still .ripples::after) {
  animation: none;
}
.dock {
  transition: scale 0.32s var(--ease);
}
.season-button:active .dock {
  scale: 0.94;
}
.ripples::before,
.ripples::after {
  transition: border-color 0.6s;
}
.season-button {
  transition: color 0.5s;
}
@keyframes hop {
  0% {
    transform: scale(0.95, 1.05);
  }
  18% {
    transform: scale(1.2, 0.76);
  }
  45% {
    transform: translateY(-24%) rotate(-10deg);
  }
  78% {
    transform: translateY(3%) scale(1.08, 0.93);
  }
  100% {
    transform: none;
  }
}
@media (max-width: 370px) {
  .season-button {
    font-size: 12px;
  }
}
</style>
