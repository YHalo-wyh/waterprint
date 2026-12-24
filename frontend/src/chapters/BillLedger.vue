<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import {
  deviceStats,
  billTime,
  formatDuration,
  formatLiters,
  formatYuan,
  ledgerRows,
  knownCharges,
  ledgerCsv,
  deviceLabel,
  two,
} from '../report/annual'
import type { UsageRecord } from '../stores/waterprint'
import Icon from '../shared/Icon.vue'
const { records, demo } = defineProps<{ records: UsageRecord[]; demo: boolean }>()
const month = ref(0)
type Device = ReturnType<typeof deviceStats>[number]
const device = ref<Device>()
const source = computed(() => device.value?.rows ?? records)
function filterBy(group?: Device) {
  month.value = 0
  device.value = group
}
defineExpose({ filterBy })
const counts = computed(() => {
  const values = Array(12).fill(0) as number[]
  for (const r of source.value) values[Number(r.date.slice(5, 7)) - 1]++
  return values
})
const max = computed(() => Math.max(...counts.value))
const rows = computed(() => ledgerRows(source.value, month.value))
const charge = computed(() => knownCharges(rows.value))
// Page only the viewport. Totals and downloads always cover the complete selection.
const page = ref(0)
const perPage = ref(5)
const pages = computed(() => Math.ceil(rows.value.length / perPage.value))
const visible = computed(() =>
  page.value < 0
    ? rows.value
    : rows.value.slice(page.value * perPage.value, (page.value + 1) * perPage.value),
)
const picker = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const expanded = ref(false)
const pageLabel = computed(() =>
  page.value < 0
    ? '连续滚动，切换账单页码'
    : '账单第 ' + (page.value + 1) + ' 页，共 ' + pages.value + ' 页，选择账单范围',
)
function range(i: number) {
  const first = i * perPage.value + 1
  const last = Math.min((i + 1) * perPage.value, rows.value.length)
  return first === last ? String(first) : first + '–' + last
}
function dismiss() {
  expanded.value = false
}
function choose(i: number) {
  page.value = i
  dismiss()
  trigger.value?.focus({ preventScroll: true })
}
function focusOption(i: number) {
  const buttons = picker.value?.querySelectorAll<HTMLButtonElement>('[role=option]')
  if (!buttons?.length) return
  const node = buttons[(i + buttons.length) % buttons.length]
  node.focus({ preventScroll: true })
  node.scrollIntoView({ block: 'nearest' })
}
async function toggle() {
  expanded.value = !expanded.value
  if (expanded.value) {
    await nextTick()
    focusOption(page.value)
  }
}
function closeOutside(e: Event) {
  if (e.target instanceof Node && !picker.value?.contains(e.target)) dismiss()
}
function resize() {
  dismiss()
  const target =
    innerWidth <= 760
      ? Math.floor((innerHeight * 0.37 - 48) / 64)
      : Math.floor((innerHeight * 0.48 - 48) / 76)
  const size = Math.min(6, Math.max(2, target))
  if (page.value >= 0) page.value = Math.floor((page.value * perPage.value) / size)
  perPage.value = size
}
watch(
  rows,
  () => {
    page.value = 0
    dismiss()
  },
  { flush: 'sync' },
)
onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
  document.addEventListener('pointerdown', closeOutside)
  document.addEventListener('focusin', closeOutside)
  window.addEventListener('scroll', dismiss)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  document.removeEventListener('pointerdown', closeOutside)
  document.removeEventListener('focusin', closeOutside)
  window.removeEventListener('scroll', dismiss)
})
let touchX = 0
function swipe(event: TouchEvent) {
  const delta = event.changedTouches[0].clientX - touchX
  if (Math.abs(delta) > 42 && page.value >= 0)
    page.value = Math.max(0, Math.min(pages.value - 1, page.value + (delta < 0 ? 1 : -1)))
}
function detail(row: UsageRecord) {
  return [
    row.location,
    deviceLabel(row.device),
    row.missingDuration ? '' : formatDuration(row.duration),
    row.liters == null ? '' : formatLiters(row.liters) + ' 升',
  ]
    .filter(Boolean)
    .join(' · ')
}
function download() {
  const blob = new Blob([ledgerCsv(rows.value)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.download =
    (demo ? '示例-' : '') +
    (device.value ? '单台设备-' : '') +
    '水迹-2026' +
    (month.value ? '-' + two(month.value) : '') +
    '.csv'
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>
<template>
  <section id="ledger" class="scene ledger">
    <div class="spread">
      <div class="text">
        <h2>{{ device ? '设备账单' : '全年账单' }}</h2>
        <div :key="month" class="number" aria-live="polite">
          <template v-if="charge.amount != null">{{ formatYuan(charge.amount) }} <small>元</small></template>
          <template v-else>{{ rows.length }} <small>笔</small></template>
        </div>
        <p>
          {{ month ? month + ' 月' : '2026 年' }} ·
          {{
            charge.count === 0
              ? '无金额记录'
              : charge.count === rows.length
                ? rows.length + ' 笔热水账单'
                : rows.length + ' 笔中有 ' + charge.count + ' 笔记录了金额'
          }}
        </p>
        <div class="months" role="group" aria-label="账单月份">
          <button :aria-pressed="!month" @click="month = 0">全年</button>
          <button
            v-for="(count, i) of counts"
            :key="i"
            :disabled="!count"
            :aria-label="i + 1 + ' 月 ' + count + ' 笔'"
            :aria-pressed="month === i + 1"
            @click="month = month === i + 1 ? 0 : i + 1"
          >
            <span :style="{ '--level': count / max }"></span>{{ i + 1 }}
          </button>
        </div>
      </div>
      <div class="book" data-stars="stream" data-brightness="0">
        <div class="book-head">
          <button class="device-filter" v-if="device" @click="filterBy()" aria-label="清除设备筛选">
            <span>{{ device.name }}</span
            ><Icon name="close" />
          </button>
          <b v-else>{{ demo ? '示例账单' : '仅自己可见' }}</b>
          <button @click="download">
            <Icon name="download" />{{ month ? month + ' 月' : device ? '导出' : '全年' }} CSV
          </button>
        </div>
        <div class="columns"><span>日期</span><span>时间</span><span>金额（元）</span></div>
        <div
          :key="(device?.name ?? '') + '-' + month + '-' + page"
          @touchstart.passive="touchX = $event.changedTouches[0].clientX"
          @touchend.passive="swipe"
          tabindex="0"
          role="region"
          aria-label="逐笔热水记录"
          class="ledger-scroll"
          @keydown.stop
        >
          <ol :start="Math.max(0, page) * perPage + 1">
            <li v-for="(item, i) of visible" :key="i">
              <div class="columns">
                <time :datetime="item.date">{{ item.date.slice(5).replace('-', ' / ') }}</time>
                <span>{{ billTime(item) || '—' }}</span>
                <b>{{ item.missingAmount ? '—' : formatYuan(item.amount) }}</b>
              </div>
              <small v-if="detail(item)">{{ detail(item) }}</small>
            </li>
          </ol>
        </div>
        <div v-if="pages > 1" class="ledger-pages">
          <button aria-label="上一页账单" :disabled="page <= 0" @click="page--"><Icon name="prev" /></button>
          <div ref="picker" class="page-picker" @keydown.stop @keydown.esc.prevent="choose(page)">
            <button
              ref="trigger"
              class="selector"
              :aria-label="pageLabel"
              :aria-expanded="expanded"
              aria-haspopup="listbox"
              @click="toggle"
              @keydown.down.prevent="toggle"
              @keydown.up.prevent="toggle"
            >
              <span>{{ page < 0 ? '连续滚动' : range(page) }}</span>
              <span class="total-count">/ {{ rows.length }} 笔</span>
              <Icon name="down" />
            </button>
            <div
              v-if="expanded"
              class="page-options"
              role="listbox"
              aria-label="选择账单范围"
              @keydown.home.prevent="focusOption(0)"
              @keydown.end.prevent="focusOption(-1)"
            >
              <div class="page-ranges">
                <button
                  v-for="(_, i) in pages"
                  :key="i"
                  role="option"
                  :aria-selected="page === i"
                  :tabindex="page === i ? 0 : -1"
                  @click="choose(i)"
                  @keydown.down.prevent="focusOption(i + 1)"
                  @keydown.up.prevent="focusOption(i - 1)"
                >
                  第 {{ i + 1 }} 页 <span>{{ range(i) }} 笔</span>
                </button>
              </div>
              <button
                role="option"
                :aria-selected="page < 0"
                :tabindex="page < 0 ? 0 : -1"
                @click="choose(-1)"
                @keydown.down.prevent="focusOption(0)"
                @keydown.up.prevent="focusOption(pages - 1)"
              >
                连续滚动
              </button>
            </div>
          </div>
          <button aria-label="下一页账单" :disabled="page < 0 || page >= pages - 1" @click="page++">
            <Icon name="next" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.ledger .spread {
  width: min(85%, 1130px);
}
.ledger .number {
  font-size: clamp(48px, min(6vw, 10dvh), 90px);
}
.ledger .text p {
  margin-top: var(--space-xs);
  color: var(--muted);
  font-size: 17px;
}
.months {
  display: grid;
  grid-template-columns: 1.75fr repeat(12, 1fr);
  max-width: 490px;
  align-items: end;
  margin-top: var(--space-xl);
}
.months button {
  flex-direction: column;
  gap: var(--space-sm);
  font-size: 14px;
  border-radius: var(--pill);
  padding-block: var(--space-xs);
  color: var(--muted);
  font-weight: 400;
}
.months button:disabled {
  background: var(--mist);
  color: var(--subtle);
  cursor: not-allowed;
  opacity: 0.7;
}
.months button:first-child {
  margin-right: var(--space-xs);
}
.months button span {
  display: block;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  width: 12px;
  height: 72px;
  background: var(--ice);
  border-radius: var(--pill);
}
.months span:after {
  content: '';
  position: absolute;
  inset: auto 0 0;
  height: 100%;
  transform-origin: bottom;
  transform: scaleY(var(--level));
  border-radius: var(--pill);
  background: linear-gradient(var(--glint), var(--blue));
  transition: transform 0.4s var(--ease);
}
.months button[aria-pressed='true'] {
  background: var(--blue);
  color: var(--white);
}
.months button:is(:hover, [aria-pressed='true']) span:after {
  background: var(--glint);
}
.book {
  padding: var(--space-md) var(--space-lg);
  background: linear-gradient(145deg, var(--white), var(--foam));
  border-radius: 20px;
  box-shadow: var(--shadow);
  text-align: left;
  min-width: 0;
}
.book-head,
.columns {
  display: grid;
  align-items: center;
}
.book-head {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px dashed var(--edge);
  padding-bottom: var(--space-xs);
}
.device-filter {
  max-width: 58%;
  min-width: 0;
}
.device-filter span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.book-head b {
  font-weight: 400;
  font-size: 14px;
  color: var(--muted);
}
.book button {
  color: var(--blue);
  font-size: 14px;
}
.columns {
  grid-template-columns: 1fr 1fr 1fr;
  line-height: 1.55;
  padding-right: var(--space-xs);
}
.columns time {
  white-space: nowrap;
}
.columns > *:last-child {
  text-align: right;
}
.book > .columns {
  color: var(--muted);
  font-size: 13px;
  padding-block: var(--space-sm);
}
.ledger-pages {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px dashed var(--edge);
  margin-top: var(--space-2xs);
  padding-top: var(--space-xs);
}
.ledger-pages > button {
  width: 44px;
  border-radius: 50%;
  background: var(--mist);
}
.ledger-pages > button:not(:disabled):hover {
  background: var(--ice);
}
.ledger-pages > button:disabled {
  background: transparent;
  color: var(--muted);
}
.page-picker {
  position: relative;
}
.page-picker .selector {
  padding: 0 10px;
  gap: 6px;
  border-radius: var(--pill);
}
.selector .total-count {
  color: var(--muted);
  font-weight: 500;
}
.selector .icon {
  transition: rotate 0.2s;
  width: 16px;
}
.selector[aria-expanded='true'] .icon {
  rotate: 180deg;
}
.page-options {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  translate: -50%;
  width: min(232px, 74vw);
  padding: 6px;
  border-radius: 20px;
  border: 1px solid var(--inkline);
  background: var(--white);
  box-shadow: 0 12px 38px #17447129;
  z-index: 4;
  animation: openPages 0.2s var(--ease);
  transform-origin: bottom;
}
.page-ranges {
  max-height: min(29dvh, 210px);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--track) transparent;
}
.page-options button {
  width: 100%;
  border-radius: var(--pill);
  justify-content: flex-start;
  padding: 0 16px;
  font-size: 14px;
  font-weight: 500;
  color: var(--muted);
  min-height: 42px;
}
.page-options button::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.page-options button span {
  margin-left: auto;
  font-size: 13px;
}
.page-options button:hover,
.page-options button:focus-visible {
  background: var(--mist);
  outline-offset: -2px;
}
.page-options button[aria-selected='true'] {
  background: var(--sky);
  color: var(--blue);
  font-weight: 650;
}
.page-options button[aria-selected='true']::before {
  background: currentColor;
}
.page-options > button {
  margin-top: 4px;
  justify-content: center;
  color: var(--blue);
}
.page-options > button:not([aria-selected='true'])::before {
  display: none;
}
@keyframes openPages {
  from {
    opacity: 0;
    transform: translateY(5px) scale(0.97);
  }
}
.ledger-scroll:has(+ .ledger-pages) {
  max-height: min(calc(48dvh - 48px), 465px);
}
.book ol {
  list-style: none;
  padding: 0;
  margin: 0;
}
.ledger-scroll {
  max-height: min(48dvh, 465px);
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--track) transparent;
  animation: enter 0.4s var(--ease);
}
.book li {
  padding-block: var(--space-sm);
  border-top: 1px solid var(--inkline);
  font-size: 16px;
}
.book li small {
  display: block;
  margin-top: var(--space-2xs);
  color: var(--muted);
  font-size: 13px;
  overflow-wrap: anywhere;
}
.book li b {
  font-weight: 600;
  color: var(--blue);
}
@media (max-width: 940px) {
  .ledger .spread {
    width: 90%;
  }
  .book {
    padding: var(--space-xs) var(--space-md) var(--space-md);
  }
  .months button {
    font-size: 12px;
  }
  .months button:first-child {
    margin-right: 0;
  }
}
@media (max-width: 760px) {
  .ledger .spread {
    gap: var(--space-md);
    max-width: 480px;
  }
  .ledger .text h2 {
    font-size: clamp(26px, 4dvh, 36px);
  }
  .ledger .number {
    font-size: clamp(36px, 6dvh, 55px);
    margin-top: var(--space-xs);
  }
  .ledger .text p {
    font-size: 14px;
    margin-top: var(--space-2xs);
  }
  .months {
    margin: var(--space-sm) auto 0;
  }
  .months button {
    gap: var(--space-2xs);
    padding-block: var(--space-2xs);
  }
  .months button span {
    height: 4dvh;
    width: 9px;
  }
  .ledger-scroll {
    max-height: 37dvh;
  }
  .ledger-scroll:has(+ .ledger-pages) {
    max-height: calc(37dvh - 48px);
  }
  .book li {
    font-size: 15px;
    padding-block: var(--space-xs);
  }
  .book li small {
    font-size: 12px;
  }
  .book-head {
    padding-bottom: 0;
  }
  .ledger-pages {
    padding-top: var(--space-2xs);
  }
  .book > .columns {
    padding-block: var(--space-xs);
  }
}
@media (max-width: 760px) and (max-height: 710px) {
  .ledger .spread {
    gap: var(--space-xs);
  }
  .ledger-scroll {
    max-height: 30dvh;
  }
  .ledger-scroll:has(+ .ledger-pages) {
    max-height: max(118px, calc(30dvh - 48px));
  }
  .months button span {
    display: none;
  }
  .months {
    margin-top: 0;
  }
  .ledger .number {
    margin-top: 0;
  }
  .book {
    padding-block: 0 var(--space-xs);
  }
}
</style>
