<script setup lang="ts">
import Avatar from './Avatar.vue'
import { computed, ref } from 'vue'
import { leaders, labels, type Metric } from './ranking'
import { useWaterprintStore } from './stores/waterprint'
import { formatLiters, formatYuan, formatDuration, two } from './report'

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
const choices: Metric[] = ['amount', 'duration', 'volume', 'count']
const ranked = computed(() => leaders(store.rankings, metric.value))
</script>
<template>
  <div class="community-board" data-stars="stream" data-brightness="0">
    <div class="tabs" role="group" aria-label="社区榜单">
      <button
        v-for="key in choices"
        :key="key"
        :aria-pressed="metric === key"
        @click="selectMetric(key)"
      >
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
            >签名
          </button>
          <div v-show="opened === row.id" :id="'note-' + row.id" class="signed-note">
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
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  background: var(--mist);
  border-radius: 25px;
  margin: 0 0 clamp(14px, 2.5dvh, 25px);
  padding: 4px;
  gap: 4px;
  border: none;
}
.community-board > .tabs button {
  min-height: 38px;
  padding: 0 5px;
  border-radius: 21px;
}
.community-board > .tabs button[aria-pressed='true'] {
  color: var(--white);
  background: var(--blue);
  box-shadow: 0 4px 11px #075ade24;
}
.community-board .board-body {
  min-height: 0;
  border: none;
  overflow: auto;
  padding: 0 3px;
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
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  border-bottom: 1px solid var(--inkline);
  gap: 0 10px;
}
.board-rows li a {
  border: 0;
  min-width: 0;
}
.rank-user {
  display: flex;
  align-items: center;
  gap: 7px;
  --avatar-size: 28px;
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
  font: 18px/1.8 var(--font-body);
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
    transform: perspective(460px) rotateX(-65deg) translateY(-5px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (max-width: 440px) {
  .board-rows li a {
    grid-template-columns: 1.4em minmax(0, 1fr) auto;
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
