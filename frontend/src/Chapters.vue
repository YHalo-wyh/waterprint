<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import FogCard from './FogCard.vue'
import DurationScene from './DurationScene.vue'
import RankNote from './RankNote.vue'
import DeviceScene from './DeviceScene.vue'
import BillLedger from './BillLedger.vue'
import BillReceipt from './BillReceipt.vue'
import {
  deviceStats,
  averageYuan,
  billTime,
  hasDuration,
  receiptTotals,
  waterMemories,
  two,
  hasPlaces,
  validLocation,
  waterFor,
  formatLiters,
  formatYuan,
} from './report'
import VolumeScene from './VolumeScene.vue'
import WaterCalendar from './WaterCalendar.vue'
import MonthlyTide from './MonthlyTide.vue'
import type { Report, UsageRecord } from './stores/waterprint'

const props = defineProps<{
  report: Report
  devices: ReturnType<typeof deviceStats>
  records: UsageRecord[]
  active: string
  still: boolean
  published: boolean
}>()
const emit = defineEmits<{ poster: []; ledger: []; price: []; flow: [value: number] }>()
const r = props.report // App keys the chapter tree by report version.
const metric = ref(0)
const amountCount = r.amountCount ?? r.totalUsageCount
const bill = receiptTotals(r)
const adjustable = props.records.some(row => row.liters == null && !row.missingAmount && row.amount > 0)
const totals = [
  ['次数', r.totalUsageCount, '次', r.activeDays + ' 天留下了热水记录'],
  ['天数', r.activeDays, '天', '平均每天 ' + +(r.totalUsageCount / r.activeDays).toFixed(1) + ' 次'],
  ...(amountCount
    ? [
        [
          amountCount === r.totalUsageCount ? '总花费' : '已知花费',
          formatYuan(r.totalAmount),
          '元',
          '平均每笔约 ' + averageYuan(r.totalAmount, amountCount) + ' 元',
        ],
      ]
    : []),
]
const memories = waterMemories(r, props.records)
const selectedMemory = ref(0)
const entry = computed(() => memories[selectedMemory.value])
const longest = computed(() => entry.value.key === 'longest')
const day = computed(() => entry.value.date.split('-').map(Number))
const dayRows = computed(() =>
  props.records
    .filter((row) => row.date === entry.value.date)
    .sort((a, b) => (a.hour ?? 24) - (b.hour ?? 24)),
)
const minutes = (value: number) => (value > 0 && value < 0.1 ? '< 0.1' : +value.toFixed(1))
const hours = Array.from({ length: 24 }, (_, h) => r.hourStats?.find((s) => s.hour === h)?.count ?? 0)
const known = hours.reduce((a, b) => a + b, 0)
const maxHour = Math.max(...hours, 1)
const hour = ref(Math.max(0, hours.indexOf(maxHour)))
const phase = computed(() => {
  if (!known) return 'unknown'
  if (hour.value < 5 || hour.value >= 20) return 'evening'
  if (hour.value < 8) return 'dawn'
  return hour.value < 17 ? 'noon' : 'dusk'
})
const places = hasPlaces(r) ? r.locationStats!.filter((p) => validLocation(p.location) && p.count > 0) : []
const water = waterFor(r)
const place = ref(0)
const markers = [
  [50, 26],
  [29, 37],
  [71, 41],
  [54, 68],
  [19, 57],
]
const marker = computed(() => markers[place.value % markers.length])
const markerStart = computed(() => Math.floor(place.value / markers.length) * markers.length)
const ledger = ref<InstanceType<typeof BillLedger>>()
function browse(device?: number) {
  ledger.value?.filterBy(device === undefined ? undefined : props.devices[device])
  emit('ledger')
}
const revealed = ref(false)
defineExpose({ revealed })

function selectLocation(index: number) {
  place.value = (index + places.length) % places.length
  const button = document.querySelector<HTMLElement>('.places button:nth-child(' + (place.value + 1) + ')')
  if (button && button.parentElement) {
    const list = button.parentElement
    list.scrollTop = button.offsetTop - (list.clientHeight - button.offsetHeight) / 2
  }
}
function flip(delta: number) {
  selectedMemory.value = (selectedMemory.value + delta + memories.length) % memories.length
}
let startX = 0
function capture(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return
  startX = e.clientX
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}
function swipe(e: PointerEvent, target: 'calendar' | 'campus') {
  if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return
  const distance = e.clientX - startX
  if (Math.abs(distance) < 32) return
  if (target === 'calendar') flip(distance < 0 ? 1 : -1)
  else selectLocation(place.value + (distance < 0 ? 1 : -1))
}
function dial(e: PointerEvent) {
  if (!known) return
  const target = e.currentTarget as HTMLElement
  if (e.type === 'pointerdown') capture(e)
  if (!target.hasPointerCapture(e.pointerId)) return
  const box = target.getBoundingClientRect()
  const x = e.clientX - box.left - box.width / 2
  const y = e.clientY - box.top - box.height / 2
  if (Math.hypot(x, y) > box.width * 0.18) {
    hour.value = (Math.round((Math.atan2(x, -y) * 12) / Math.PI) + 24) % 24
  }
}
</script>

<template>
  <section id="overview" class="scene total">
    <div class="spread">
      <div class="text">
        <h2>热水日历</h2>
        <div :key="metric" class="number" aria-live="polite">
          {{ totals[metric][1] }} <small>{{ totals[metric][2] }}</small>
        </div>
        <p>{{ totals[metric][3] }}。</p>
        <RankNote :metric="metric === 0 ? 'count' : metric === 1 ? 'days' : 'amount'" />
        <div class="tabs" role="group" aria-label="年度数据">
          <button v-for="(item, i) in totals" :key="item[0]" :aria-pressed="metric === i" @click="metric = i">
            {{ item[0] }}
          </button>
        </div>
        <button v-if="!bill && adjustable" class="outline" @click="emit('price')">估算不准？调整水价</button>
      </div>
      <WaterCalendar :report="r" :records="records" />
    </div>
  </section>

  <DurationScene v-if="hasDuration(r)" :report="r" :records="records" />
  <BillReceipt
    v-if="bill"
    :bill="bill"
    :has-water="!!water"
    :adjustable="adjustable"
    @price="emit('price')"
    :records="records"
    :still="still"
    @ledger="browse()"
  />
  <BillLedger ref="ledger" v-if="records.length" :records="records" :demo="r.source === 'demo'" />
  <VolumeScene
    v-if="water"
    :water="water"
    :year="r.year"
    :active="active === 'volume'"
    :still="still"
    :published="published"
    :adjustable="adjustable"
    @price="emit('price')"
    @flow="emit('flow', $event)"
  />
  <section id="peak" class="scene memory">
    <div class="spread">
      <div class="text">
        <h2 v-if="longest">最久的<br />一场热水雨。</h2>
        <h2 v-else-if="entry.key === 'first'">今年的<br />第一滴热水。</h2>
        <h2 v-else-if="entry.key === 'latest'">最近一次，<br />水还温着。</h2>
        <h2 v-else>水声最密的<br />那一天。</h2>
        <p aria-live="polite">
          {{ day[1] }} 月 {{ day[2] }} 日，<template v-if="!longest"
            >用了 <b>{{ entry.count }}</b> 次热水</template
          ><template v-else-if="places.length && validLocation(r.longest?.location)"
            >在{{ r.longest?.location }}，</template
          ><template v-if="entry.duration"
            ><br />{{ longest ? '一次用了' : '合计' }} <b>{{ minutes(entry.duration) }}</b> 分钟</template
          ><template v-if="amountCount === r.totalUsageCount"
            >，花费 {{ formatYuan(entry.amount) }} 元</template
          >。
        </p>
        <RankNote v-if="longest || entry.key === 'peak'" :metric="longest ? 'longest' : 'peak'" />
        <div v-if="memories.length > 1" class="tabs" role="group" aria-label="翻看用水日历">
          <button
            v-for="(m, i) in memories"
            :key="m.key"
            :aria-pressed="i === selectedMemory"
            @click="selectedMemory = i"
          >
            {{ m.label }}
          </button>
        </div>
      </div>
      <div
        class="almanac"
        data-stars="orbit"
        data-brightness=".24"
        @pointerdown="capture"
        @pointerup="swipe($event, 'calendar')"
      >
        <div class="sheet-day" :key="entry.key">
          <div class="date-head">{{ day[0] }} 年 {{ day[1] }} 月</div>
          <time :datetime="entry.date">{{ two(day[2]) }}</time>
          <div class="weekday">星期{{ '日一二三四五六'[new Date(entry.date).getUTCDay()] }}</div>
          <div v-if="!longest && dayRows.length" class="day-rows">
            <div v-for="(row, i) of dayRows" :key="i">
              <span
                >{{ billTime(row) || '第 ' + (i + 1) + ' 次' }}　{{
                  places.length && validLocation(row.location) ? row.location : ''
                }}</span
              ><span>{{
                row.liters != null
                  ? formatLiters(row.liters) + ' 升'
                  : row.duration
                    ? minutes(row.duration) + ' 分钟'
                    : row.missingAmount
                      ? ''
                      : '¥' + formatYuan(row.amount)
              }}</span>
            </div>
          </div>
          <div v-else class="date-summary">
            {{
              longest ? '单次用水 ' + minutes(entry.duration) + ' 分钟' : '当天用水 ' + entry.count + ' 次'
            }}
          </div>
        </div>
      </div>
    </div>
  </section>

  <section v-if="known" id="time" :class="['scene', 'clock', phase]">
    <div class="spread">
      <div class="text">
        <h2>热水时钟</h2>
        <p>
          {{ r.source === 'qzxy' ? '热水账单最多的时段' : '最常用热水的时段' }}<br /><b>{{
            r.favoriteTime
          }}</b
          >。
        </p>
        <RankNote metric="busiestHour" />
        <input
          type="range"
          min="0"
          max="23"
          v-model.number="hour"
          aria-label="选择小时"
          :aria-valuetext="hour + ' 点，' + hours[hour] + ' 次'"
        />
      </div>
      <div
        class="dial"
        data-stars="orbit"
        data-brightness=".7"
        aria-hidden="true"
        @pointerdown="dial"
        @pointermove="dial"
      >
        <i
          v-for="(count, h) in hours"
          :key="h"
          :class="{ lit: known && h === hour }"
          :style="{ '--turn': h * 15 + 'deg', '--pct': count / maxHour }"
        >
          <b v-if="h % 3 === 0">{{ two(h) }}</b>
        </i>
        <span class="dial-arm" :style="{ '--turn': hour * 15 + 'deg' }"></span>
        <div class="dial-center">
          <strong>{{ two(hour) + ':00' }}</strong
          >{{ hours[hour] + ' 次用水' }}
        </div>
      </div>
    </div>
  </section>

  <section v-if="places.length" id="place" class="scene route">
    <div class="spread">
      <div class="text">
        <h2>熟悉的水声</h2>
        <RankNote metric="placeVisits" />
        <div class="places" role="group" aria-label="用水地点">
          <button
            v-for="(item, index) in places"
            :key="item.location"
            :aria-pressed="place === index"
            @click="selectLocation(index)"
          >
            {{ two(index + 1) }}<strong>{{ item.location }}</strong
            ><span v-if="item.count">{{ item.count }} 次</span>
          </button>
        </div>
      </div>
      <div
        class="island"
        data-stars="orbit"
        data-brightness=".23"
        @pointerdown="capture"
        @pointerup="swipe($event, 'campus')"
      >
        <img src="/art/campus.webp" width="1200" height="950" alt="校园建筑示意模型" draggable="false" />
        <button
          v-for="(spot, i) in places.slice(markerStart, markerStart + markers.length)"
          :key="spot.location"
          class="campus-beacon"
          :style="{ left: markers[i][0] + '%', top: markers[i][1] + '%' }"
          :aria-label="spot.location + '，' + spot.count + ' 次'"
          :aria-pressed="place === markerStart + i"
          @pointerdown.stop
          @click="selectLocation(markerStart + i)"
        >
          <i>{{ two(markerStart + i + 1) }}</i>
        </button>
        <div
          :key="place"
          class="pin"
          aria-live="polite"
          :style="{ '--pin-x': marker[0] + '%', '--pin-y': marker[1] + '%' }"
        >
          <Icon name="map" />{{ places[place].location }}
        </div>
        <p>校园示意 · {{ places[place].count }} 次</p>
      </div>
    </div>
  </section>

  <DeviceScene
    @bills="browse"
    v-if="devices.length"
    :devices="devices"
    :places="!!places.length"
    :active="active === 'devices'"
    :still="still"
  />
  <MonthlyTide :report="r" :records="records" />

  <section id="personality" class="scene identity">
    <div class="spread">
      <div class="text">
        <h2 v-if="revealed">
          你的年度水纹<br /><span>{{ r.personality.name }}</span>
        </h2>
        <h2 v-else>雾里的水纹</h2>
        <p aria-live="polite">
          {{ revealed ? r.personality.reason : '擦净最后一片雾，看看十二个月的水纹。' }}
        </p>
        <div class="row">
          <button v-if="!revealed" class="primary" @click="revealed = true">直接揭晓</button>
          <template v-else>
            <button class="primary" @click="emit('poster')"><Icon name="download" />生成年度海报</button>
            <button class="outline" @click="revealed = false">重新擦雾</button>
          </template>
        </div>
      </div>
      <FogCard :months="r.monthStats" :revealed="revealed" @reveal="revealed = true" />
    </div>
  </section>
</template>
