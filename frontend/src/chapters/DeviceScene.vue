<script setup lang="ts">
import { computed, ref } from 'vue'
import { deviceStats, knownCharges, formatYuan, two } from '../report/annual'
import Icon from '../shared/Icon.vue'
const props = defineProps<{
  devices: ReturnType<typeof deviceStats>
  active: boolean
  still: boolean
  places: boolean
}>()
const emit = defineEmits<{ bills: [index: number] }>()
const selected = ref(0)
const item = computed(() => props.devices[selected.value])
const days = computed(() => new Set(item.value.rows.map((r) => r.date)).size)
const charge = computed(() => knownCharges(item.value.rows))
const running = ref(true)
const tilt = ref(0)
const intensity = computed(() => item.value.rows.length / props.devices[0].rows.length)
const jets = Array.from({ length: 61 }, (_, i) => {
  const phi = i * 2.4,
    r = Math.sqrt(i / 60)
  return { x: Math.cos(phi) * r * 118, z: Math.sin(phi) * r * 26, phase: i * 0.37 }
})
function step(by: number) {
  selected.value = (selected.value + by + props.devices.length) % props.devices.length
  running.value = true
}
let anchor = 0,
  moved = false
function steer(e: PointerEvent) {
  const target = e.currentTarget as HTMLElement
  if (e.type === 'pointerdown' && e.isPrimary && e.button === 0) {
    target.setPointerCapture(e.pointerId)
    anchor = e.clientX
    moved = false
  }
  if (!target.hasPointerCapture(e.pointerId)) return
  moved ||= Math.abs(e.clientX - anchor) > 6
  if (moved) tilt.value = Math.max(-78, Math.min(78, ((e.clientX - anchor) * 340) / target.clientWidth))
}
function toggle(e: MouseEvent) {
  if (!e.detail || !moved) running.value = !running.value
}
</script>
<template>
  <section id="devices" class="scene devices">
    <div class="spread">
      <div class="text">
        <h2>那一场热水雨</h2>
        <div class="reading" :key="selected" aria-live="polite">
          <p class="device-name">{{ item.name }}</p>
          <small v-if="places && item.location">{{ item.location }}</small>
          <div class="number">{{ item.rows.length }} <small>次</small></div>
          <p>
            {{ days }} 个用水日<template v-if="charge.amount != null">
              · {{ charge.count < item.rows.length ? '已知' : '' }}花费
              {{ formatYuan(charge.amount) }} 元</template
            >
          </p>
        </div>
        <div class="row">
          <template v-if="devices.length > 1">
            <button class="round" aria-label="上一台设备" @click="step(-1)"><Icon name="prev" /></button>
            <span>{{ two(selected + 1) }} / {{ two(devices.length) }}</span>
            <button class="round" aria-label="下一台设备" @click="step(1)"><Icon name="next" /></button>
          </template>
          <button class="device-bills" @click="emit('bills', selected)">
            设备明细 <Icon name="receipt" />
          </button>
        </div>
      </div>
      <button
        class="shower"
        :class="{ off: !running, asleep: !active || still }"
        :aria-pressed="running"
        aria-label="切换花洒水流动画，左右拖动改变水流方向"
        data-stars="shower"
        data-brightness="0"
        @pointerdown="steer"
        @pointermove="steer"
        @lostpointercapture="tilt = 0"
        @click="toggle"
      >
        <svg viewBox="0 0 500 500" aria-hidden="true">
          <defs>
            <linearGradient id="steel">
              <stop stop-color="var(--blue)" />
              <stop offset=".08" stop-color="var(--glint)" />
              <stop offset=".23" stop-color="var(--white)" />
              <stop offset=".36" stop-color="var(--ice)" />
              <stop offset=".62" stop-color="var(--current)" />
              <stop offset=".78" stop-color="var(--deep)" />
              <stop offset=".96" stop-color="var(--glint)" />
              <stop offset="1" stop-color="var(--white)" />
            </linearGradient>
            <radialGradient id="plate" cx=".45" cy=".2" r=".8">
              <stop stop-color="var(--white)" />
              <stop offset=".54" stop-color="var(--ice)" />
              <stop offset="1" stop-color="var(--glint)" />
            </radialGradient>
            <linearGradient id="pour" x2="0" y2="1">
              <stop stop-color="var(--blue)" stop-opacity=".6" />
              <stop offset=".55" stop-color="var(--current)" />
              <stop offset="1" stop-color="var(--spray)" stop-opacity=".54" />
            </linearGradient>
          </defs>
          <g :transform="'translate(' + tilt + ' 0)'">
            <ellipse cx="250" cy="424" rx="166" ry="33" fill="url(#plate)" opacity=".43" />
            <g class="rain">
              <ellipse
                v-for="i in 4"
                :key="i"
                cx="250"
                cy="424"
                rx="177"
                ry="39"
                fill="none"
                stroke="var(--current)"
                stroke-width="2"
                class="pool"
                :style="{ animationDelay: -0.67 * i + 's' }"
              />
            </g>
          </g>
          <path d="M237 22Q250 14 263 22V65H237Z" fill="url(#steel)" />
          <ellipse cx="250" cy="22" rx="13" ry="4" fill="var(--ice)" />
          <ellipse cx="250" cy="74" rx="43" ry="21" fill="url(#steel)" />
          <g :transform="'rotate(' + -tilt * 0.09 + ' 250 98)'">
            <path
              d="M105 112V96C105 42 395 42 395 96V112Z"
              fill="url(#steel)"
              stroke="var(--white)"
              stroke-width="2"
            />
            <ellipse
              cx="250"
              cy="112"
              rx="145"
              ry="39"
              fill="url(#plate)"
              stroke="var(--white)"
              stroke-width="3"
            />
            <ellipse
              cx="250"
              cy="112"
              rx="134"
              ry="34"
              fill="none"
              stroke="var(--current)"
              stroke-opacity=".5"
            />
            <ellipse
              v-for="(j, i) of jets"
              :key="i"
              :cx="250 + j.x"
              :cy="112 + j.z"
              rx="4"
              ry="2.5"
              fill="var(--blue)"
              stroke="var(--white)"
            />
          </g>
          <g class="rain" fill="none" stroke-linecap="round" stroke="url(#pour)">
            <template v-for="(j, i) of jets" :key="i">
              <path
                :d="
                  'M' +
                  (250 + j.x) +
                  ' ' +
                  (114 + j.z - tilt * 0.00157 * j.x) +
                  ' q' +
                  (j.x * 0.36 + tilt) * 0.85 +
                  ' 112 ' +
                  (j.x * 0.36 + tilt) +
                  ' ' +
                  (310 + j.x * 0.00157 * tilt)
                "
                :style="{ animationDelay: -j.phase + 's', animationDuration: 0.9 + 0.09 * (i % 5) + 's' }"
                :opacity="i % 3 === 0 || i / 61 < intensity ? 0.72 + j.z / 90 : 0"
                :stroke-width="i % 4 === 0 ? 3.5 : 2.2"
                :stroke-dasharray="i % 4 === 0 ? '1 20 3 18 7 8' : '15 13 40 26 8 12'"
              />
            </template>
          </g>
        </svg>
      </button>
    </div>
  </section>
</template>
<style scoped>
.devices h2 {
  font-size: clamp(38px, 4.6vw, 72px);
}
.devices .row {
  gap: var(--space-lg);
  margin-top: var(--space-lg);
  font: 600 14px var(--font-number);
}
.devices .device-bills {
  color: var(--blue);
  font-size: 14px;
}
.devices .reading {
  animation: enter 0.36s var(--ease);
  overflow-wrap: anywhere;
}
.devices .reading p {
  margin-top: var(--space-xs);
  overflow-wrap: anywhere;
}
.devices .reading .device-name {
  font-size: clamp(19px, 2.1vw, 29px);
  font-weight: 600;
  margin-top: var(--space-lg);
}
.devices .reading > small {
  color: var(--muted);
}
.devices .number {
  margin-top: var(--space-md);
}
.shower {
  width: min(100%, 66dvh);
  aspect-ratio: 1;
  justify-self: center;
  touch-action: pan-y;
  cursor: grab;
  user-select: none;
  filter: drop-shadow(0 14px 18px var(--dust));
}
.shower:active {
  cursor: grabbing;
}
.shower svg {
  width: 100%;
  overflow: visible;
  pointer-events: none;
}
.rain {
  transition: opacity 0.33s ease;
}
.off .rain {
  opacity: 0;
}
.rain path {
  animation: stream 1s linear infinite;
  transition: opacity 0.3s ease;
}
.shower:not(:active) svg > g[transform] {
  transition: transform 0.28s ease-out;
}
.shower:not(:active) .rain path {
  transition:
    opacity 0.3s ease,
    d 0.28s ease-out;
}
.pool {
  transform-origin: 250px 424px;
  animation: spread 2.68s ease-out infinite;
}
.asleep .rain *,
.off .rain * {
  animation-play-state: paused;
}
@keyframes stream {
  to {
    stroke-dashoffset: -228;
  }
}
@keyframes spread {
  0% {
    transform: scale(0.52);
    opacity: 0;
  }
  30% {
    opacity: 0.65;
  }
  100% {
    transform: scale(1);
    opacity: 0;
  }
}
@media (max-width: 760px) {
  .devices .spread {
    gap: var(--space-xs);
  }
  .devices .reading .device-name {
    font-size: 18px;
    margin-top: var(--space-sm);
  }
  .devices .row,
  .devices .number {
    margin-top: var(--space-xs);
    gap: var(--space-sm);
  }
  .devices .shower {
    width: min(82vw, 40dvh);
  }
}
@media (max-width: 760px) and (max-height: 710px) {
  .devices .shower {
    width: 33dvh;
  }
  .devices .reading .device-name,
  .devices .reading p,
  .devices .number {
    margin-top: 0;
  }
}
</style>
