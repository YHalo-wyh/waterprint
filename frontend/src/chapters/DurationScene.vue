<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Report, UsageRecord } from '../stores/waterprint'
import { formatDuration, billTime, two } from '../report/annual'
import RankNote from '../community/RankNote.vue'

const props = defineProps<{ report: Report; records: UsageRecord[] }>()
const r = props.report
const known = r.durationCount ?? r.totalUsageCount
const sessions = props.records
  .filter((row) => !row.missingDuration)
  .sort(
    (a, b) =>
      a.date.localeCompare(b.date) || (a.hour ?? 0) - (b.hour ?? 0) || (a.minute ?? 0) - (b.minute ?? 0),
  )
const top = r.longest!
const firstLongest = Math.max(
  0,
  sessions.findIndex((row) => row.date === top.date && row.duration === top.duration),
)
const index = ref(firstLongest)
const current = computed(() => sessions[index.value] ?? top)
const label = computed(() => current.value.date.slice(5).split('-').map(Number).join(' 月 ') + ' 日')
const reading = computed(() => {
  const seconds = Math.round(current.value.duration * 60)
  const h = Math.floor(seconds / 3600)
  return (h ? two(h) + ':' : '') + two(Math.floor((seconds % 3600) / 60)) + ':' + two(seconds % 60)
})
const level = computed(() => Math.max(0, Math.min(1, current.value.duration / top.duration)))
</script>
<template>
  <section id="duration" class="scene duration-scene">
    <div class="spread">
      <div class="text">
        <h2>花洒下的<br />时间</h2>
        <p class="total-label">
          {{ known === r.totalUsageCount ? '全年累计' : known + ' 次有时长记录，累计' }}
        </p>
        <div class="duration-total">{{ formatDuration(r.totalDuration) }}</div>
        <p>平均每次 {{ formatDuration(r.totalDuration / known) }}</p>
        <RankNote metric="duration" />
        <button class="outline" :aria-pressed="index === firstLongest" @click="index = firstLongest">
          单次最长 · {{ formatDuration(top.duration) }}
        </button>
      </div>
      <div class="water-timer" data-stars="orbit" data-brightness="0">
        <div class="timer-face">
          <svg viewBox="0 0 400 400" aria-hidden="true">
            <defs>
              <linearGradient id="watch-water" x1="0" x2=".7" y1="0" y2="1">
                <stop stop-color="var(--glint)" />
                <stop offset="1" stop-color="var(--lapis)" />
              </linearGradient>
            </defs>
            <circle cx="200" cy="200" r="187" stroke="var(--ice)" fill="none" stroke-width="8" />
            <g transform="rotate(-90 200 200)">
              <circle
                cx="200"
                cy="200"
                r="187"
                stroke="url(#watch-water)"
                fill="none"
                stroke-linecap="round"
                stroke-width="8"
                pathLength="100"
                :stroke-dasharray="level * 100 + ' 100'"
              />
            </g>
            <path
              v-for="n in 60"
              :key="n"
              :d="n % 5 ? 'M200 29v6' : 'M200 28v15'"
              :transform="'rotate(' + n * 6 + ' 200 200)'"
              :stroke="n % 5 ? 'var(--track)' : 'var(--dark)'"
              stroke-width="2"
            />
            <g class="timer-hand" :style="{ rotate: level * 360 + 'deg' }">
              <image href="/art/pearl.webp" x="187" y="0" width="26" height="26" />
            </g>
          </svg>
          <div class="timer-reading" aria-live="polite">
            <span>{{ current.duration === top.duration ? '单次最长' : '第 ' + (index + 1) + ' 次' }}</span>
            <strong :class="{ hours: reading.length > 5 }" :aria-label="formatDuration(current.duration)">{{
              reading
            }}</strong>
            <span>{{ label }} {{ sessions[index] ? billTime(sessions[index]) : '' }}</span>
          </div>
        </div>
        <input
          v-if="sessions.length > 1"
          v-model.number="index"
          aria-label="逐次查看热水时长"
          :aria-valuetext="label + '，' + formatDuration(current.duration)"
          type="range"
          min="0"
          :max="sessions.length - 1"
        />
      </div>
    </div>
  </section>
</template>
