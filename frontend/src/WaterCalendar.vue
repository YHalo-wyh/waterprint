<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Report, UsageRecord } from './stores/waterprint'
import { two, formatYuan } from './report'

const props = defineProps<{ report: Report; records: UsageRecord[] }>()
const r = props.report
const counts = new Map<string, number>()
for (const row of props.records) counts.set(row.date, (counts.get(row.date) || 0) + 1)
const costs = new Map<string, number>()
if (props.records.length && r.amountCount === r.totalUsageCount)
  for (const row of props.records) costs.set(row.date, (costs.get(row.date) ?? 0) + row.amount)
const cells = Array.from({ length: 12 }, (_, m) => {
  const month = m + 1
  return Array.from({ length: new Date(Date.UTC(r.year, month, 0)).getUTCDate() }, (_, d) => {
    const date = r.year + '-' + two(month) + '-' + two(d + 1)
    return { month, day: d + 1, date, count: counts.get(date) || 0 }
  })
})
const all = cells.flat()
const current = ref(
  Math.max(
    0,
    all.findIndex((day) => day.date === r.peakDay.date),
  ),
)
const selected = computed(() => all[current.value])
const reading = computed(() => {
  const d = selected.value
  const amount = costs.get(d.date)
  return !d.count
    ? '没有用水记录'
    : '用水 ' + d.count + ' 次' + (amount != null ? ' · ¥' + formatYuan(amount) : '')
})
const max = Math.max(1, ...counts.values())
// Combine dates with the same count so pointer movement only repaints the selection.
const marks = new Map<number, string>()
for (const { month, day, count } of all) {
  const x = 20 * day - 10
  const y = 25 * month - 12.5
  marks.set(count, (marks.get(count) || '') + 'M' + x + ' ' + y + 'h0.01')
}
const busiest = r.monthStats.reduce((a, b) => (b.count > a.count ? b : a))
function point(event: PointerEvent) {
  if (!event.isPrimary) return
  const el = event.currentTarget as SVGSVGElement
  if (event.type === 'pointerdown') el.setPointerCapture(event.pointerId)
  if (!el.hasPointerCapture(event.pointerId) && event.pointerType !== 'mouse') return
  const rect = el.getBoundingClientRect()
  const row = Math.min(11, Math.max(0, Math.floor(((event.clientY - rect.top) / rect.height) * 12)))
  const col = Math.min(
    cells[row].length - 1,
    Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * 31)),
  )
  current.value = all.indexOf(cells[row][col])
}
function key(event: KeyboardEvent) {
  const { month, day } = selected.value
  const sameDay = (row: number) => all.indexOf(cells[row][Math.min(day, cells[row].length) - 1])
  const next: Record<string, number> = {
    ArrowRight: current.value + 1,
    ArrowLeft: current.value - 1,
    ArrowDown: sameDay(Math.min(11, month)),
    ArrowUp: sameDay(Math.max(0, month - 2)),
    Home: 0,
    End: all.length - 1,
  }
  if (!(event.key in next)) return
  event.preventDefault()
  current.value = Math.max(0, Math.min(all.length - 1, next[event.key]))
}
</script>
<template>
  <figure class="water-calendar" data-stars="stream" data-brightness="0">
    <template v-if="records.length">
      <figcaption>
        <strong>{{ selected.month }} 月 {{ selected.day }} 日</strong>
        <span>{{ reading }}</span>
      </figcaption>
      <div class="calendar-matrix">
        <div aria-hidden="true">
          <span v-for="n in 12" :key="n" :class="{ chosen: n === selected.month }">{{ two(n) }}</span>
        </div>
        <svg
          viewBox="0 0 620 300"
          role="slider"
          aria-label="逐日查看用水次数"
          :aria-valuenow="current + 1"
          :aria-valuetext="selected.date + '，' + reading"
          aria-valuemin="1"
          :aria-valuemax="all.length"
          tabindex="0"
          @keydown="key"
          @pointerdown="point"
          @pointermove="point"
        >
          <rect x="0" :y="25 * (selected.month - 1)" width="620" height="25" rx="12" class="calendar-row" />
          <path
            v-for="[count, d] in marks"
            :key="count"
            :d="d"
            stroke-linecap="round"
            :stroke-width="count ? 10 + (6 * count) / max : 5.5"
            :class="{ wet: count > 0 }"
            :opacity="count ? 0.66 + (0.34 * count) / max : 0.55"
          />
          <circle
            :cx="20 * selected.day - 10"
            :cy="25 * selected.month - 12.5"
            r="9.1"
            class="calendar-ring"
          />
        </svg>
      </div>
    </template>
    <template v-else>
      <figcaption>热水次数最多的月份</figcaption>
      <div class="number">{{ busiest.month }} <small>月</small></div>
      <p>这个月共用水 {{ busiest.count }} 次。</p>
    </template>
  </figure>
</template>
