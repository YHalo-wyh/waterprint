<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { averageYuan, formatYuan, referenceVolume, type Receipt } from './report'
import { drawReceipt, receiptImage } from './receipt'
import Icon from './Icon.vue'
import RankNote from './RankNote.vue'
import type { UsageRecord } from './stores/waterprint'
import VolumeScene from './VolumeScene.vue'

const emit = defineEmits<{ ledger: []; price: [] }>()
const { bill, hasWater, records, still } = defineProps<{
  bill: Receipt
  hasWater: boolean
  adjustable: boolean
  records?: UsageRecord[]
  still: boolean
}>()
const trial = ref<HTMLDialogElement>()
const comparing = ref(false)
const estimate = computed(() => referenceVolume(bill, records))
function compare() {
  comparing.value = true
  trial.value?.showModal()
}
const paper = ref<HTMLCanvasElement>()
const selected = ref(0)
const ready = ref(false)
const error = ref('')
const totals = [
  ['合计', formatYuan(bill.amount), bill.months + ' 个月里，留下了 ' + bill.count + ' 笔账单。'],
  ['每笔平均', averageYuan(bill.amount, bill.count), '按 ' + bill.count + ' 笔热水账单计算。'],
  ['日均花费', averageYuan(bill.amount, bill.days), '只算使用热水的 ' + bill.days + ' 天。'],
]
onMounted(async () => {
  try {
    await drawReceipt(paper.value!, bill)
    ready.value = true
  } catch {
    error.value = '小票图片生成失败，仍可切换查看金额。'
  }
})
function download() {
  if (!paper.value || !ready.value) return
  const link = document.createElement('a')
  link.download = 'waterprint-' + bill.year + '-receipt.png'
  link.href = receiptImage(paper.value)
  link.click()
}
</script>

<template>
  <section id="receipt" class="scene receipt">
    <div class="spread">
      <div class="text">
        <h2>热水小票</h2>
        <div :key="selected" class="number" aria-live="polite">
          <small v-if="selected">约 </small>{{ totals[selected][1] }} <small>元</small>
        </div>
        <p>
          {{ totals[selected][2] }}<template v-if="!hasWater"><br />仅计账单金额。</template>
        </p>
        <RankNote :metric="selected === 0 ? 'amount' : selected === 1 ? 'perBill' : 'perDay'" />
        <div class="tabs" role="group" aria-label="查看热水花费">
          <button
            v-for="([label], i) in totals"
            :key="label"
            :aria-pressed="i === selected"
            @click="selected = i"
          >
            {{ label }}
          </button>
        </div>
        <div class="row">
          <button class="primary" :disabled="!ready" @click="download">
            <Icon name="download" />保存小票
          </button>
          <button v-if="records?.length === bill.count" class="outline" @click="emit('ledger')">
            全年明细<Icon name="down" />
          </button>
          <button
            v-if="adjustable" class="estimate-link" @click="emit('price')"
          >{{hasWater ? '估算不准？调整水价' : '按水价估算用水量'}}</button>
          <button
            v-else-if="!hasWater && bill.source === 'qzxy' && bill.amount > 0"
            class="estimate-link"
            @click="compare"
          >
            按参考价试算
          </button>
        </div>
        <p v-if="error" role="status">{{ error }}</p>
      </div>
      <canvas
        ref="paper"
        class="bill-paper"
        data-stars="stream"
        data-brightness="0"
        width="1080"
        height="1440"
        role="img"
        :aria-label="
          bill.year +
          ' 年，' +
          bill.months +
          ' 个月有记录，' +
          bill.days +
          ' 个用水日，' +
          bill.count +
          ' 笔账单，合计 ' +
          totals[0][1] +
          ' 元，平均每笔约 ' +
          totals[1][1] +
          ' 元。'
        "
      ></canvas>
    </div>
    <dialog
      class="trial"
      ref="trial"
      aria-label="用参考价试算热水量"
      @click.self="trial?.close()"
      @close="comparing = false"
    >
      <button class="round close" aria-label="返回真实账单" @click="trial?.close()">
        <Icon name="close" />
      </button>
      <VolumeScene
        v-if="comparing"
        :water="estimate"
        :year="bill.year"
        :active="comparing"
        :still="still"
        published
        :preview="records?.length === bill.count ? 'perBill' : 'total'"
      />
    </dialog>
  </section>
</template>
