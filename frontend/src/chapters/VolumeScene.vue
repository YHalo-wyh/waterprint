<script setup lang="ts">
import { computed, ref } from 'vue'
import type { WaterVolume } from '../stores/waterprint'
import { formatLiters, litersOf } from '../report/annual'
import { comparisons, percentage, scenes, analogy } from '../report/waterScale'
import RankNote from '../community/RankNote.vue'
import ParticleView from '../effects/ParticleView.vue'

const props = defineProps<{
  water: WaterVolume
  year: number
  active: boolean
  still: boolean
  published: boolean
  adjustable?: boolean
  preview?: 'perBill' | 'total'
}>()
const emit = defineEmits<{ flow: [rate: number]; price: [] }>()
const particle = ref<InstanceType<typeof ParticleView>>()
let startX: number | undefined
function begin(e: PointerEvent) {
  if (!e.isPrimary) return
  const slider = e.currentTarget as HTMLInputElement
  slider.focus({ preventScroll: true })
  slider.setPointerCapture(e.pointerId)
  startX = e.clientX
  particle.value?.pulse(e)
}
function drag(e: PointerEvent) {
  const slider = e.currentTarget as HTMLInputElement
  if (startX == null || !slider.hasPointerCapture(e.pointerId) || Math.abs(e.clientX - startX) < 4) return
  const r = slider.getBoundingClientRect()
  split.value = Math.max(0, Math.min(100, Math.round((100 * (e.clientX - r.left)) / r.width)))
}
const selected = ref(0)
const split = ref(48)
const details = ref<HTMLDialogElement>()
const current = computed(() => scenes[selected.value])
const amount = computed(() => litersOf(props.water, props.water.flow))
</script>

<template>
  <section :id="preview ? undefined : 'volume'" class="scene volume-scene">
    <div class="spread">
      <div class="volume-copy">
        <h2 v-if="preview">按参考价试算</h2>
        <h2 v-else>
          {{ year }} 年，{{ water.missing ? '已知用水量' : '你用了'
          }}{{ water.minutes || water.priced != null ? '约' : '' }}
        </h2>
        <div class="liters">
          <span v-if="preview">约 </span>{{ formatLiters(amount) }} <span>升热水</span>
        </div>
        <p aria-live="polite">
          {{ current.before }} <strong>{{ analogy(amount, selected) }}</strong>
        </p>
        <RankNote v-if="!preview" metric="volume" />
        <div class="tabs" role="group" aria-label="选择用水量参照">
          <button
            v-for="(item, i) of scenes"
            :key="item.label"
            :aria-pressed="selected === i"
            @click="selected = i"
          >
            {{ item.label }}
          </button>
        </div>
        <p v-if="preview" class="trial-note">
          参考价 {{ water.price }} 元/升 · {{ preview === 'perBill' ? '逐笔试算' : '总额试算' }}，不计入报告。
        </p>
        <div v-else class="flow">
          <label v-if="water.minutes"
            >花洒流量
            <input
              v-if="!published"
              aria-label="每分钟出水量（升）"
              type="range"
              min="2"
              max="20"
              step="0.5"
              :value="water.flow"
              @input="emit('flow', Number(($event.target as HTMLInputElement).value))"
            />
            <span>{{ water.flow }} 升/分</span>
          </label>
          <span v-else-if="water.priced == null">来自记录中的升数</span>
          <span v-if="water.priced != null"
            >{{ water.priceSource === 'reference' ? '参考价' : '换算单价' }} {{ water.price }} 元/升</span
          >
          <button @click="details?.showModal()">计算依据</button>
          <button v-if="adjustable" class="price-action" @click="emit('price')">估算不准？调整水价</button>
        </div>
        <p class="missing" v-if="water.missing">{{ water.missing }} 条记录缺少换算数据，未计入。</p>
      </div>
      <div class="comparison" data-stars="drop" data-brightness="0">
        <div class="split-view" :style="{ '--split': split + '%' }">
          <ParticleView
            ref="particle"
            :shape="selected"
            :depth="amount / 20000"
            :split="split"
            :moving="active && !still"
          />
          <div class="divider" aria-hidden="true">
            <svg viewBox="0 0 44 44">
              <path
                d="m17 16-6 6 6 6m10-12 6 6-6 6"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            v-model.number="split"
            @pointerdown.prevent="begin"
            @pointermove="drag"
            @lostpointercapture="startX = undefined"
            aria-label="拖动分屏，左侧是你的水滴，右侧是参照物"
            :aria-valuetext="'水滴显示 ' + split + '%，' + current.label + '显示 ' + (100 - split) + '%'"
          />
        </div>
        <div class="split-caption">
          <span>热水量</span><span>{{ current.label }}</span>
        </div>
      </div>
    </div>
    <dialog
      v-if="!preview"
      ref="details"
      class="reference"
      aria-label="用水量计算依据"
      @click.self="details?.close()"
    >
      <div class="sheet">
        <h2>用水量怎么算？</h2>
        <p v-if="water.measured > 0 || (water.priced == null && !water.minutes)">
          账单直接记录的水量合计 {{ formatLiters(water.measured) }} 升。
        </p>
        <p v-if="water.minutes">
          其余可按时长换算的 {{ +water.minutes.toFixed(2) }} 分钟按每分钟 {{ water.flow }} 升估算。
          关水间隔和水压都会影响结果。
        </p>
        <p v-if="water.priced != null">
          缺少实测升数时，按{{ water.priceSource === 'reference' ? '参考价' : '报告单价' }}
          {{ water.price }} 元/升换算，合计约 {{ formatLiters(water.priced) }} 升。
          <template v-if="water.priceSource">每笔实付金额除以单价，四舍五入到毫升后相加。</template>
          <template v-if="water.priceSource === 'reference'">参考价可能与学校实际收费不同。</template>
        </p>
        <p>{{ current.detail }}</p>
        <details>
          <summary>换成更大的参照物</summary>
          <p v-for="item in comparisons" :key="item.name">
            约占{{ item.name }}的 <b>{{ percentage(amount, item.liters) }}</b
            >。{{ item.detail }}
            <a v-if="item.href" :href="item.href" target="_blank" rel="noopener noreferrer">{{
              item.cite
            }}</a>
          </p>
        </details>
        <button class="primary full" @click="details?.close()">知道了</button>
      </div>
    </dialog>
  </section>
</template>
