<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  buildReport,
  referencePrice,
  formatLiters,
  litersOf,
  waterFor,
  type Report,
  type UsageRecord,
} from '../report/annual'
const props = defineProps<{ report: Report; records: UsageRecord[]; busy: boolean }>()
const emit = defineEmits<{ apply: [value: number | null] }>()
const initial = props.report.water?.price
const customized = props.report.water?.priceSource === 'custom'
const input = ref(initial?.toString() ?? '')
const price = computed(() => {
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(input.value.trim())) return
  const n = Number(input.value)
  return Number.isFinite(n) && n >= 0.000001 ? n : undefined
})
const estimate = computed(() => {
  if (!price.value) return
  return waterFor(buildReport(props.records, props.report.source, props.report.nickname, price.value))
})
</script>

<template>
  <form class="price-editor" @submit.prevent="price && emit('apply', price)">
    <p>按默认参考价 {{ referencePrice }} 元/升估算。可改用学校实际单价，实测升数和实付金额保持不变。</p>
    <label for="unit-price">学校热水单价</label>
    <div class="price-input">
      <input
        id="unit-price"
        v-model="input"
        inputmode="decimal"
        required
        maxlength="20"
        :placeholder="'例如 ' + referencePrice"
        :readonly="busy"
        aria-describedby="price-note"
      />
      <span>元 / 升</span>
    </div>
    <div id="price-note" aria-live="polite">
      <p v-if="estimate" class="estimate">
        {{ estimate.missing ? '已知用水量约' : '全年用水量约' }}
        <strong>{{ formatLiters(litersOf(estimate, report.water?.flow ?? estimate.flow)) }}</strong> 升
        <small v-if="estimate.missing">另有 {{ estimate.missing }} 笔缺少换算数据。</small>
      </p>
      <p v-else-if="input" role="alert">请填写不低于 0.000001 元/升的有效单价。</p>
      <p v-else>填入单价，即可预览估算结果。</p>
    </div>
    <p class="price-scope">
      {{
        report.source === 'demo' ? '仅在本次示例中试算。' : '单价会保存在你的账号中。已分享的报告保持原样。'
      }}
    </p>
    <button class="primary full" :disabled="busy || !price || price === initial">
      {{ busy ? '正在更新…' : '更新报告' }}
    </button>
    <button v-if="customized" class="full" type="button" :disabled="busy" @click="emit('apply', null)">
      恢复参考价
    </button>
  </form>
</template>

<style scoped>
.price-input {
  display: flex;
  align-items: center;
  position: relative;
  margin-top: 8px;
}
.price-input input {
  margin: 0;
  height: 56px;
  padding-right: 86px;
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
.price-input span {
  position: absolute;
  right: 16px;
  color: var(--muted);
  font-size: 15px;
}
.price-editor p {
  line-height: 1.75;
}
#price-note p {
  padding: 15px;
  border-radius: 16px;
  background: var(--sky);
  color: var(--dark);
  overflow-wrap: anywhere;
}
#price-note strong {
  font: 600 25px/1.4 var(--font-number);
  color: var(--blue);
}
#price-note small {
  display: block;
}
.price-editor .price-scope {
  color: var(--muted);
  font-size: 13px;
}
</style>
