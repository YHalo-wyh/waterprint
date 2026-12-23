<script setup lang="ts">
import Avatar from './Avatar.vue'
import Icon from './Icon.vue'
import { computed, ref, watch } from 'vue'
import { leaders, labels, type Metric, type PublicStats } from './ranking'
import { useWaterprintStore } from './stores/waterprint'
import { formatLiters, formatYuan, formatDuration, two } from './report'

defineProps<{ busy: boolean }>()
defineEmits<{ like: [row: PublicStats] }>()
const store = useWaterprintStore()
const opened = ref('')
function reveal(id: string) {
  opened.value = opened.value === id ? '' : id
}
function selectMetric(key: Metric) {
  metric.value = key
  opened.value = ''
}
const metric = ref<Metric>('amount')
const metrics: Metric[] = ['amount', 'duration', 'volume', 'count']
const choices = computed(() =>
  metrics.filter((key) => key !== 'duration' || store.rankings.some((row) => (row.duration ?? 0) > 0)),
)
watch(choices, (keys) => {
  if (!keys.includes(metric.value)) selectMetric('amount')
})
const ranked = computed(() => leaders(store.rankings, metric.value))
</script>
<template>
  <div class="community-board" data-stars="stream" data-brightness="0">
    <div class="tabs" role="group" aria-label="社区榜单">
      <button v-for="key in choices" :key="key" :aria-pressed="metric === key" @click="selectMetric(key)">
        {{ labels[key] }}
      </button>
    </div>
    <div class="board-body" aria-live="polite">
      <div v-if="store.rankingError" class="empty-board">
        <button class="outline" @click="store.loadRankings">重新加载榜单</button>
      </div>
      <ol v-else-if="ranked.length" class="board-rows" aria-label="公开热水报告排名">
        <li v-for="row in ranked.slice(0, 10)" :key="row.id">
          <a :href="'/report/' + row.id"
            ><i>{{ two(row.place) }}</i
            ><span class="rank-user"
              ><Avatar :avatar-key="row.avatarKey" /><span>{{ row.nickname }}</span></span
            >
            <b v-if="metric === 'amount'">¥{{ formatYuan(row.value) }}</b>
            <b v-else-if="metric === 'duration'">{{ formatDuration(row.value) }}</b>
            <b v-else-if="metric === 'volume'"
              >{{ row.water?.minutes || row.water?.priced != null ? '约 ' : ''
              }}{{ formatLiters(row.value) }} 升</b
            >
            <b v-else>{{ row.value }} 次</b></a
          >
          <button
            v-if="row.signature"
            type="button"
            class="signed"
            :aria-label="(opened === row.id ? '收起' : '查看') + row.nickname + '的签名'"
            :aria-expanded="opened === row.id"
            :aria-controls="'note-' + row.id"
            @click="reveal(row.id)"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="19"
              height="19"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <rect x="2" y="5" width="20" height="14" rx="3" />
              <path d="m3 7 8 6q1 .8 2 0l8-6" /></svg
            ><span>签名</span>
          </button>
          <button
            type="button"
            class="love"
            :aria-pressed="row.liked"
            :disabled="busy"
            :aria-label="'点赞 ' + row.nickname + ' 的报告'"
            @click="$emit('like', row)"
          >
            <Icon name="heart" />{{ row.likes }}
          </button>
          <div v-if="row.signature" v-show="opened === row.id" :id="'note-' + row.id" class="signed-note">
            <p>{{ row.signature }}</p>
            <small>—— {{ row.nickname }}</small>
          </div>
        </li>
      </ol>
      <div v-else class="empty-board">
        <svg viewBox="0 0 240 132" aria-hidden="true">
          <g fill="none" stroke="var(--current)">
            <ellipse
              v-for="i of 5"
              :key="i"
              cx="120"
              cy="93"
              :rx="i * 21"
              :ry="i * 6"
              :opacity="1 - i * 0.15"
            />
          </g>
          <image href="/art/pearl.webp" x="88" y="9" width="64" height="64" />
        </svg>
        <p>还没有同学上榜</p>
      </div>
      <small>每人一份 · 仅计最新公开报告的完整数据</small>
    </div>
  </div>
</template>
<style scoped>
.community-board {
  margin-top: clamp(16px, 3dvh, 28px);
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.community-board > .tabs {
  display: flex;
  width: fit-content;
  max-width: 100%;
  background: var(--mist);
  border-radius: 25px;
  margin: 0 0 clamp(14px, 2.5dvh, 25px);
  padding: 4px;
  gap: 4px;
  border: none;
}
.community-board > .tabs button {
  min-height: 38px;
  padding: 0 clamp(8px, 2.1vw, 28px);
  border-radius: 21px;
}
.community-board > .tabs button[aria-pressed='true'] {
  color: var(--white);
  background: var(--blue);
  box-shadow: 0 4px 11px #075ade24;
}
.community-board .board-body {
  border: 1px solid var(--inkline);
  background: var(--foam);
  border-radius: 24px;
  padding: 8px clamp(12px, 3vw, 46px) 20px;
}
.board-rows {
  max-height: none;
  overflow: visible;
}
.community-board .empty-board {
  padding: 20px 0 28px;
  height: auto;
  min-height: clamp(150px, 27dvh, 300px);
  gap: 16px;
}
.community-board .empty-board svg {
  height: clamp(80px, 13dvh, 155px);
  max-width: 200px;
  margin: 0 auto;
}
.community-board .board-body > small {
  display: block;
  padding-top: 16px;
  text-align: center;
  margin-top: 4px;
}
@media (max-height: 660px) {
  .community-board {
    margin-top: 10px;
  }
  .community-board .empty-board {
    min-height: 108px;
    gap: 7px;
    padding: 6px 0;
  }
  .community-board > .tabs {
    margin-bottom: 8px;
  }
  .community-board .board-body > small {
    padding-top: 8px;
    margin-top: 6px;
  }
}

.board-rows li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  border-bottom: 1px solid var(--inkline);
  gap: 0 clamp(10px, 2vw, 28px);
}
.board-rows .love {
  grid-column: 3;
  grid-row: 1;
  color: var(--muted);
  gap: 5px;
  min-width: 50px;
}
.love:hover {
  color: #d53b65;
}
.board-rows li a {
  border: 0;
  min-width: 0;
}
.rank-user {
  display: flex;
  align-items: center;
  gap: 7px;
  --avatar-size: 38px;
  font-family: var(--font-user);
}
.rank-user :deep(img) {
  flex-shrink: 0;
}
.signed {
  color: var(--blue);
  font-size: 13px;
  gap: 5px;
  min-height: 44px;
  white-space: nowrap;
}
.signed svg {
  transition: transform 0.25s;
}
.signed[aria-expanded='true'] svg {
  transform: rotate(-14deg) translateY(-2px);
}
.signed-note {
  grid-column: 1/-1;
  transform-origin: top;
  padding: 12px 20px;
  margin: 0 2px 14px;
  background: linear-gradient(120deg, #fdfffe, #e4f5fc);
  border: 1px solid var(--edge);
  border-radius: 4px 16px 16px;
  overflow-wrap: anywhere;
  animation: unfold 0.44s var(--ease) both;
}
.signed-note p {
  font: 18px/1.8 var(--font-user);
  margin: 0;
}
.signed-note small {
  display: block;
  text-align: right;
  color: var(--muted);
}
@keyframes unfold {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (max-width: 540px) {
  .community-board > .tabs {
    width: 100%;
  }
  .community-board > .tabs button {
    padding: 0;
    font-size: 13px;
  }
  .board-rows .signed span {
    display: none;
  }
  .board-rows .love {
    gap: 3px;
    min-width: 35px;
    font-size: 13px;
  }
  .board-rows li a {
    grid-template-columns: 1.4em minmax(0, 1fr);
    gap: 3px 8px;
  }
  .board-rows li a b {
    grid-column: 2;
    margin-left: 26px;
    font-size: 14px;
  }
  .board-rows li a i {
    font-size: 15px;
    grid-row: 1 / 3;
  }
  .board-rows li {
    gap: 0 6px;
  }
  .signed {
    gap: 3px;
  }
  .rank-user {
    --avatar-size: 22px;
    gap: 4px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .signed-note {
    animation: none;
  }
  .signed svg {
    transition: none;
  }
}
</style>
