<script setup lang="ts">
import { computed, inject } from 'vue'
import { labels, type Metric, type compare } from './ranking'
const props = defineProps<{ metric: Metric }>()
const lookup = inject<(m: Metric) => ReturnType<typeof compare>>('comparison', () => undefined)
const result = computed(() => lookup(props.metric))
</script>
<template>
  <div class="rank-note" v-if="result">
    {{ labels[metric] }}超过社区 <b>{{ result.percent }}%</b> 的同学
  </div>
</template>
