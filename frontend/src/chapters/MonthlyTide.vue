<script setup lang="ts">
import RankNote from '../community/RankNote.vue'
import { computed, ref } from 'vue'
import { formatLiters, litersOf, waterFor, two, formatYuan } from '../report/annual'
import type { Report, UsageRecord } from '../stores/waterprint'

const props = defineProps<{ report: Report; records: UsageRecord[] }>()
const costs = Array<number>(12).fill(0)
const showCosts =
  props.records.length === props.report.totalUsageCount &&
  props.report.amountCount === props.report.totalUsageCount
if (showCosts) for (const row of props.records) costs[Number(row.date.slice(5, 7)) - 1] += row.amount
const water = waterFor(props.report)
const items = computed(() =>
  props.report.monthStats.map((m) => {
    const entry = water?.months[m.month - 1]
    const liters = entry && water && entry.missing !== m.count ? litersOf(entry, water.flow) : null
    const label =
      entry && liters != null
        ? (entry.missing ? '已知 ' : '') +
          (entry.minutes || entry.priced != null ? '约 ' : '') +
          formatLiters(liters) +
          ' 升'
        : '水量未记录'
    return { ...m, liters, label }
  }),
)
const hasVolume = computed(() => items.value.some((m) => m.count && m.liters != null))
const coords = computed(() => {
  const values = items.value.map((m) => (hasVolume.value ? (m.liters ?? 0) : m.count))
  const max = Math.max(...values) || 1
  return values.map((v, i) => ({
    x: i * 100 + 50,
    y: 262 - (205 * v) / max,
    missing: hasVolume.value && items.value[i].liters === null && !!items.value[i].count,
  }))
})
const isZeroVolume = computed(() => hasVolume.value && items.value.every((m) => !m.liters))
const peak = computed(() => {
  const points = coords.value
  const first = items.value.findIndex((m) => m.count && (!hasVolume.value || m.liters !== null))
  return points.reduce((best, point, i) => (point.y < points[best].y ? i : best), Math.max(0, first))
})
const month = ref(peak.value + 1)
const active = computed(() => items.value[month.value - 1])
const pointer = computed(() => coords.value[month.value - 1])
const paths = computed(() => {
  // Start a new stretch after an unknown reading so the curve never implies zero use.
  const result: { top: string; fill: string }[] = []
  const points = coords.value
  for (let i = 0; i < points.length; i++) {
    if (points[i].missing) continue
    const start = points[i]
    let top = 'M' + (start.x - 50) + ' ' + start.y + ' H' + start.x
    while (i < points.length - 1 && !points[i + 1].missing) {
      const a = points[i],
        b = points[++i]
      top += ' C' + (a.x + 50) + ' ' + a.y + ' ' + (b.x - 50) + ' ' + b.y + ' ' + b.x + ' ' + b.y
    }
    top += ' H' + (points[i].x + 50)
    result.push({ top, fill: top + ' V320 H' + (start.x - 50) + 'Z' })
  }
  return result
})
function move(e: PointerEvent) {
  if (!e.isPrimary) return
  const target = e.currentTarget as HTMLElement
  if (e.type === 'pointerdown') target.setPointerCapture(e.pointerId)
  if (!target.hasPointerCapture(e.pointerId)) return
  const box = target.getBoundingClientRect()
  month.value = Math.min(12, Math.max(1, 1 + Math.floor((12 * (e.clientX - box.left)) / box.width)))
}
</script>
<template>
  <section id="season" class="scene tide" :data-quarter="Math.floor((month - 1) / 3)">
    <div class="tide-spread">
      <div class="tide-heading">
        <div>
          <h2>月度潮汐</h2>
          <p>
            <span v-if="isZeroVolume">已记录的水量合计为零。</span>
            <span v-else>{{ peak + 1 }} 月{{ hasVolume ? '热水量最高' : '热水次数最多' }}。</span>
          </p>
          <RankNote metric="busiestMonth" />
        </div>
        <div class="tide-reading" aria-live="polite">
          <strong>{{ two(month) }} 月</strong>
          <span
            >{{ active.count ? '用水 ' + active.count + ' 次' : '暂无记录'
            }}<br v-if="active.count && hasVolume" />
            {{ active.count && hasVolume ? active.label : '' }}
            <template v-if="active.count && showCosts"
              ><br />¥{{ formatYuan(costs[month - 1]) }}</template
            ></span
          >
        </div>
      </div>
      <div class="tide-graph" data-stars="stream" data-brightness="0">
        <div class="tide-glass" @pointerdown="move" @pointermove="move">
          <svg viewBox="0 0 1200 320" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="tide-level" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stop-color="var(--water-crest)" stop-opacity=".8" />
                <stop offset=".42" stop-color="var(--spray)" stop-opacity=".42" />
                <stop offset="1" stop-color="var(--glint)" stop-opacity="0" />
              </linearGradient>
            </defs>
            <g v-for="(path, i) in paths" :key="i">
              <path :d="path.fill" fill="url(#tide-level)" />
              <path
                v-for="n in 12"
                :key="n"
                :d="path.top"
                :transform="'translate(0 ' + n * 19 + ') scale(1 ' + (1 - n * 0.047) + ')'"
                fill="none"
                stroke="var(--white)"
                :opacity="0.68 - n * 0.05"
                stroke-width="1"
                vector-effect="non-scaling-stroke"
              />
              <path
                :d="path.top"
                fill="none"
                stroke="var(--water-crest)"
                stroke-width="2"
                vector-effect="non-scaling-stroke"
              />
            </g>
          </svg>
          <i
            v-for="(pt, i) in coords"
            :key="i"
            :style="{ left: pt.x / 12 + '%', top: pt.y / 3.2 + '%' }"
            :class="{ missing: pt.missing }"
          ></i>
          <div class="tide-cross" :style="{ left: pointer.x / 12 + '%' }">
            <b :style="{ top: pointer.y / 3.2 + '%' }"></b>
          </div>
        </div>
        <div class="tide-months" role="group" aria-label="查看月份">
          <button
            v-for="item in items"
            :key="item.month"
            :aria-pressed="month === item.month"
            :aria-label="item.month + ' 月，' + item.count + ' 次'"
            @click="month = item.month"
          >
            {{ two(item.month) }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
