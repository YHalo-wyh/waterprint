<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { type CommunityPost, type Report, useWaterprintStore } from './stores/waterprint'
import { buddies, portraits } from './buddy'
import Icon from './Icon.vue'
import Avatar from './Avatar.vue'
import Poster from './Poster.vue'

const props = defineProps<{ posts: CommunityPost[]; busy: boolean; confirming: string }>()
const emit = defineEmits<{
  like: [post: CommunityPost]
  comment: [id: string, author: string]
  withdraw: [id: string]
  cancel: []
}>()
const store = useWaterprintStore()
const wishes = [
  '新的一年，常有惊喜',
  '愿你所愿，都有回音',
  '新岁平安，日日自在',
  '愿每一场考试都顺利',
  '愿你有梦，也有好眠',
  '新年多见想见的人',
  '愿你向阳，自在生长',
  '新年快乐，万事胜意',
  '愿你一路都有好天气',
  '愿每次出发都满载而归',
  '愿所有努力都开花',
  '愿新的一年热气腾腾',
]
// Shuffle without repeats. Updates to a card keep its original greeting.
const greetings = new Map<string, number>()
let deck: number[] = []
function greeting(id: string) {
  if (!greetings.has(id)) {
    if (!deck.length) deck = wishes.map((_, i) => i)
    greetings.set(id, deck.splice(Math.floor(Math.random() * deck.length), 1)[0])
  }
  return greetings.get(id)!
}
const cards = computed(() =>
  props.posts.map((post) => {
    const index = post.summary.buddyIndex
    const buddy = buddies[index]
    return {
      post,
      wish: wishes[greeting(post.id)],
      portrait: portraits[index] ?? '/art/pearl.webp',
      name: buddy?.name ?? '',
      color: buddy?.color ?? 'var(--blue)',
      light: buddy?.light ?? 'var(--ice)',
    }
  }),
)
const dialog = ref<HTMLDialogElement>()
const selected = ref<CommunityPost>()
const report = ref<Report>()
const error = ref('')
const notice = ref('')
let noticeTimer = 0
function notify(message: string) {
  clearTimeout(noticeTimer)
  notice.value = message
  noticeTimer = window.setTimeout(() => (notice.value = ''), 3000)
}
onBeforeUnmount(() => clearTimeout(noticeTimer))
let revision = 0
async function flip(post: CommunityPost) {
  const key = ++revision
  selected.value = post
  report.value = undefined
  error.value = notice.value = ''
  await nextTick()
  if (!dialog.value?.open) dialog.value?.showModal()
  try {
    const data = await store.getReport(post.id, true)
    if (key === revision) report.value = data
  } catch (e) {
    if (key === revision) error.value = (e as Error).message
  }
}
function reset() {
  ++revision
  selected.value = undefined
  report.value = undefined
}
</script>
<template>
  <div class="report-grid">
    <article v-for="{ post, wish, portrait, name, color, light } in cards" :key="post.id" class="postcard">
      <button
        class="cover"
        :class="{ flipped: selected?.id === post.id }"
        :style="{ '--tint': light, '--accent': color }"
        :aria-label="['翻看' + post.nickname + '的年度报告', name, wish].filter(Boolean).join('，')"
        aria-haspopup="dialog"
        @click="flip(post)"
      >
        <span class="stamp">{{ post.year }} · 年度报告 <Icon name="turn" /></span>
        <img class="mascot-art" :src="portrait" :alt="name" loading="lazy" />
        <svg class="swells" viewBox="0 0 260 58" preserveAspectRatio="none" aria-hidden="true">
          <path v-for="i in 8" :key="i" :d="'M0 ' + (14 + i * 3) + ' C94 -16 172 85 260 ' + (8 + i * 4)" />
        </svg>
        <span class="author"
          ><Avatar :avatar-key="post.avatarKey" loading="lazy" decoding="async" /><b>{{ post.nickname }}</b></span
        >
        <span class="greeting">{{ wish }}</span>
      </button>
      <div class="card-tools">
        <template v-if="confirming === '撤回' + post.id">
          <button :disabled="busy" @click="emit('withdraw', post.id)">确认撤回</button>
          <button @click="emit('cancel')">取消</button>
        </template>
        <template v-else>
          <button
            class="love"
            :aria-label="'点赞 ' + post.nickname + ' 的报告'"
            :aria-pressed="post.liked"
            :disabled="busy"
            @click="emit('like', post)"
          >
            <Icon name="heart" />{{ post.likes }}
          </button>
          <button
            :aria-label="'评论 ' + post.nickname + ' 的报告'"
            @click="emit('comment', post.id, post.nickname)"
          >
            <Icon name="message" />{{ post.messages }}
          </button>
          <button v-if="post.mine" @click="emit('withdraw', post.id)">撤回</button>
        </template>
      </div>
    </article>
  </div>
  <dialog
    ref="dialog"
    class="poster-dialog flip-dialog"
    aria-labelledby="public-report-title"
    @click.self="dialog?.close()"
    @close="reset"
  >
    <div v-if="selected" class="sheet">
      <button class="round close" aria-label="关闭" @click="dialog?.close()"><Icon name="close" /></button>
      <h2 id="public-report-title">公开年度报告</h2>
      <Poster
        v-if="report"
        :report="report"
        :name="report.nickname"
        :link-id="selected.id"
        public-card
        @notice="notify"
      />
      <p v-else-if="error" role="alert">{{ error }} <button @click="flip(selected)">重试</button></p>
      <p v-else role="status">正在翻开年度报告…</p>
      <a v-if="report" :href="'/report/' + selected.id">逐章浏览报告 <Icon name="next" /></a>
      <p v-if="notice" class="copy-status" role="status">{{ notice }}</p>
    </div>
  </dialog>
</template>
<style scoped>
.report-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 222px), 1fr));
  gap: clamp(16px, 2vw, 30px);
}
.postcard {
  container-type: inline-size;
  min-width: 0;
  border: 1px solid var(--foam);
  background: var(--white);
  box-shadow: 0 8px 28px #15529610;
  border-radius: 24px;
}
.cover {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  width: 100%;
  aspect-ratio: 1;
  gap: 0;
  border-radius: 23px 23px 0 0;
  overflow: hidden;
  background:
    radial-gradient(ellipse 76% 53% at 50% 24%, var(--tint), transparent),
    linear-gradient(155deg, #f6fcff, var(--white) 68%);
  transition: transform 0.2s ease-in;
}
.stamp,
.author,
.card-tools,
.flip-dialog a {
  display: flex;
  align-items: center;
}
.stamp {
  color: var(--accent);
  font: 650 clamp(11px, 5.4cqw, 15px) / 1.2 var(--font-body);
  justify-content: space-between;
  width: 86%;
  position: absolute;
  top: 7%;
}
.mascot-art {
  width: 51%;
  position: absolute;
  top: 12%;
  transition: transform 0.38s var(--ease);
}
.cover:hover .mascot-art {
  transform: translateY(-3%) rotate(-4deg);
}
.swells {
  position: absolute;
  z-index: -1;
  inset: 42% 0 auto;
  width: 100%;
  height: 20%;
  fill: none;
  stroke: var(--accent);
  opacity: 0.17;
}
.author {
  position: absolute;
  top: 64%;
  max-width: 89%;
  gap: 6px;
  --avatar-size: clamp(20px, 11cqw, 32px);
}
.author b {
  font: 600 clamp(12px, 6.3cqw, 18px) / 1.45 var(--font-user);
  overflow: hidden;
  text-overflow: ellipsis;
}
.greeting {
  position: absolute;
  top: 81%;
  color: var(--muted);
  font: 400 clamp(11px, 5.7cqw, 16px) / 1.5 var(--font-user);
}
.card-tools {
  justify-content: space-evenly;
  margin: 0 7%;
  border-top: 1px solid var(--inkline);
}
.card-tools button {
  color: var(--muted);
  min-width: 38px;
  gap: 5px;
  font-size: clamp(12px, 6cqw, 14px);
}
.card-tools button:hover {
  color: var(--blue);
}
.flipped {
  transform: perspective(900px) rotateY(90deg);
}
.flip-dialog[open] {
  animation: turn-over 0.46s var(--ease) both;
}
@keyframes turn-over {
  0%,
  24% {
    transform: perspective(1100px) rotateY(-90deg) scale(0.65);
    opacity: 0;
  }
  100% {
    transform: perspective(1100px) rotateY(0);
    opacity: 1;
  }
}
.flip-dialog a {
  justify-content: center;
  gap: 6px;
  color: var(--blue);
  font-size: 14px;
  min-height: 38px;
}
.flip-dialog .sheet {
  padding-bottom: 8px;
}
.flip-dialog :deep(.annual-card) {
  --hint-height: 16px;
}
.flip-dialog :deep(.annual-card:has(.local-hint)) {
  --hint-height: 38px;
}
.copy-status {
  position: absolute;
  bottom: 76px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--ink);
  color: white;
  padding: 6px 16px;
  border-radius: 24px;
  font-size: 13px;
  white-space: nowrap;
  pointer-events: none;
}
@media (max-width: 760px) {
  .cover {
    content-visibility: auto;
  }
  .report-grid {
    grid-template-columns: repeat(auto-fill, minmax(164px, 1fr));
    gap: 12px;
  }
}
@media (max-width: 410px) {
  .report-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .postcard {
    border-radius: 17px;
  }
  .cover {
    border-radius: 16px 16px 0 0;
  }
  .stamp {
    top: 5%;
  }
  .card-tools {
    margin-inline: 4%;
  }
}
</style>
