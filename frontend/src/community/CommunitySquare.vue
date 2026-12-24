<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount, nextTick } from 'vue'
import { type CommunityPost, useWaterprintStore } from '../stores/waterprint'
import { REPORT_YEAR } from '../report/annual'
import Avatar from '../shared/Avatar.vue'
import Icon from '../shared/Icon.vue'
import CommunityBoard from './CommunityBoard.vue'
import DanmakuRiver from './DanmakuRiver.vue'
import ReportGallery from './ReportGallery.vue'
import type { PublicStats } from './ranking'

type Message = Pick<CommunityPost, 'id' | 'nickname' | 'avatarKey' | 'liked' | 'likes' | 'mine'> & {
  text: string
  createdAt: string
  reportId?: string
  flagged: boolean
}
const props = defineProps<{ active: boolean; still: boolean; reportId: string; author: string }>()
const emit = defineEmits<{ login: []; notice: [text: string]; withdrawn: [id: string] }>()
const store = useWaterprintStore()
const school = computed(() => (store.isLoggedIn && store.campus?.syncedAt ? store.campus.school : null))
const nextYear = REPORT_YEAR + 1
const tabs = ['公开报告', '新年期许', '热水榜'] as const
const tab = ref<(typeof tabs)[number]>('公开报告')
const scope = ref<'all' | 'mine' | 'review'>('all')
const thread = ref<{ id: string; name: string }>()
const sort = ref<'latest' | 'popular' | 'mine'>('latest')
const posts = ref<CommunityPost[]>([])
const messages = ref<Message[]>([])
const admin = ref(false)
const more = ref(false)
const busy = ref(false)
const loading = ref(false)
const error = ref('')
const draft = ref('')
const limit = 160
const highlighted = ref('')
let highlightTimer = 0
function locate(id: string) {
  const article = document.getElementById('msg-' + id)
  if (!article) return
  article.scrollIntoView({ behavior: props.still ? 'instant' : 'smooth', block: 'nearest' })
  article.focus({ preventScroll: true })
  clearTimeout(highlightTimer)
  highlighted.value = id
  highlightTimer = window.setTimeout(() => (highlighted.value = ''), 1800)
}
const publicWall = computed(() => tab.value === '新年期许' && scope.value === 'all')
const river = computed(() =>
  publicWall.value && !thread.value ? messages.value.filter((m) => !m.reportId && !m.flagged) : [],
)
const time = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Shanghai',
})
const pending = ref('')
let revision = 0
let source: AbortController | undefined
let reconnect = 0
let timer = 0

function openThread(id?: string, name?: string) {
  scope.value = 'all'
  thread.value = id ? { id, name: name || '同学' } : undefined
  tab.value = '新年期许'
}
function resetThread() {
  if (props.reportId) openThread(props.reportId, props.author)
  else openThread()
}
watch(
  () => props.reportId,
  () => {
    thread.value = undefined
    tab.value = '公开报告'
    if (school.value) void refresh()
  },
)
watch([school, () => store.profile.id], () => {
  thread.value = undefined
  tab.value = '公开报告'
  draft.value = ''
  scope.value = 'all'
  sort.value = 'latest'
  admin.value = false
})
watch([thread, scope], () => {
  draft.value = ''
})
function chooseTab(t: (typeof tabs)[number]) {
  if (t === '新年期许') openThread()
  else tab.value = t
}
async function refresh(append = false, quiet = false) {
  if (!school.value || !props.active || tab.value === '热水榜') return
  if (quiet && (loading.value || busy.value)) return
  const key = ++revision
  if (!quiet) loading.value = true
  error.value = ''
  try {
    if (tab.value === '公开报告') {
      const query = new URLSearchParams({
        sort: sort.value,
        limit: '12',
        mine: sort.value === 'mine' ? '1' : '0',
      })
      if (append && posts.value.length) query.set('cursor', posts.value[posts.value.length - 1].id)
      const data = await store.request<CommunityPost[]>('/community?' + query)
      if (key !== revision) return
      posts.value = append
        ? posts.value.concat(data.filter((row) => !posts.value.some((prev) => prev.id === row.id)))
        : data
      more.value = data.length === 12
    } else {
      const query = new URLSearchParams({ scope: scope.value, limit: '20' })
      if (thread.value && scope.value === 'all') query.set('reportId', thread.value.id)
      if (append && messages.value.length) query.set('cursor', messages.value[messages.value.length - 1].id)
      const data = await store.request<{ admin: boolean; more: boolean; items: Message[] }>(
        '/community/messages?' + query,
      )
      if (key !== revision) return
      admin.value = data.admin
      if (append) messages.value.push(...data.items)
      else if (quiet && messages.value.length > 20 && data.more) {
        const index = messages.value.findIndex((m) => m.id === data.items[data.items.length - 1]?.id)
        messages.value = index < 0 ? data.items : data.items.concat(messages.value.slice(index + 1))
        if (index >= 0) return
      } else messages.value = data.items
      more.value = data.more
    }
  } catch (e) {
    if (key === revision) error.value = (e as Error).message || '校园广场暂时连不上。'
  } finally {
    if (key === revision) loading.value = false
  }
}
function disconnect() {
  source?.abort()
  clearTimeout(reconnect)
  source = undefined
  clearInterval(timer)
}
async function listen(signal: AbortSignal) {
  try {
    const response = await fetch('/api/community/events', {
      headers: { Authorization: 'Bearer ' + store.token, Accept: 'text/event-stream' },
      cache: 'no-store',
      signal,
    })
    if (!response.ok || !response.body) return
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    while (!signal.aborted) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += value
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() || ''
      if (lines.some((line) => line.trim() === 'data: refresh')) void refresh(false, true)
    }
  } catch {
    // The interval keeps the wall usable while the stream reconnects.
  } finally {
    if (!signal.aborted) reconnect = window.setTimeout(() => listen(signal), 6000)
  }
}
function subscribe() {
  disconnect()
  if (!school.value || !props.active || tab.value !== '新年期许' || document.hidden) return
  source = new AbortController()
  if ('TextDecoderStream' in window) void listen(source.signal)
  timer = window.setInterval(() => refresh(false, true), 20000)
}
function visible() {
  subscribe()
  if (!document.hidden) void refresh(false, true)
}
document.addEventListener('visibilitychange', visible)
onBeforeUnmount(() => {
  clearTimeout(highlightTimer)
  disconnect()
  ++revision
  document.removeEventListener('visibilitychange', visible)
})
watch([school, () => store.token, () => props.active, tab], subscribe, { immediate: true })
watch(
  [
    () => props.active,
    school,
    () => store.profile.id,
    () => store.profile.nickname,
    () => store.profile.signature,
    () => store.profile.avatarKey,
    tab,
    scope,
    thread,
    sort,
  ],
  () => {
    revision++
    pending.value = ''
    error.value = ''
    more.value = false
    messages.value = []
    posts.value = []
    loading.value = false
    window.scrollTo({ top: 0, behavior: 'instant' })
    if (tab.value === '热水榜' && school.value) void store.loadRankings()
    void refresh()
  },
  { immediate: true },
)
function nextPage() {
  void refresh(true)
}
async function act(fn: () => Promise<void>) {
  if (!store.isLoggedIn) {
    emit('login')
    return
  }
  if (busy.value) return
  busy.value = true
  try {
    await fn()
  } catch (e) {
    emit('notice', (e as Error).message)
  } finally {
    busy.value = false
    pending.value = ''
  }
}
function send() {
  const text = draft.value.trim()
  if (!text || !publicWall.value || text.length > limit) return
  void act(async () => {
    const body = { text, reportId: thread.value?.id }
    await store.request('/community/messages', { method: 'POST', body: JSON.stringify(body) })
    draft.value = ''
    await refresh()
    await nextTick()
    const own = messages.value.find((item) => item.mine && item.text === text)
    if (own) locate(own.id)
  })
}
function like(item: Message | CommunityPost | PublicStats, isPost = false) {
  void act(async () => {
    const url = '/community/' + (isPost ? '' : 'messages/') + item.id + '/like'
    const state = await store.request<{ likes: number; liked: boolean }>(url, {
      method: item.liked ? 'DELETE' : 'POST',
    })
    Object.assign(item, state)
    if (isPost) {
      // Leaderboard entries are computed copies. Keep the underlying report in sync.
      for (const row of [...posts.value, ...store.rankings]) {
        if (row.id === item.id) Object.assign(row, state)
      }
      if (tab.value === '公开报告' && sort.value === 'popular') posts.value.sort((a, b) => b.likes - a.likes)
    }
  })
}
function confirmAction(id: string, action: '删除' | '撤回' | '举报' | '保留') {
  if (!store.isLoggedIn) {
    emit('login')
    return
  }
  if (pending.value !== action + id) {
    pending.value = action + id
    return
  }
  void act(async () => {
    if (action === '撤回') {
      await store.request('/reports/' + id + '/withdraw', { method: 'POST' })
      emit('withdrawn', id)
    } else {
      await store.request('/community/messages/' + id + (action === '删除' ? '' : '/flag'), {
        method: action === '举报' ? 'POST' : 'DELETE',
      })
      if (action === '举报') emit('notice', '已提交举报，等待管理员处理。')
    }
    await refresh()
  })
}
</script>

<template>
  <section id="community" class="plaza" @keydown.esc="pending = ''">
    <div class="square-head">
      <div class="campus-heading">
        <h2 tabindex="-1" id="square-heading">校园广场</h2>
        <span v-if="school" class="campus-caption"><Icon name="map" />{{ school }}</span>
      </div>
      <slot />
    </div>
    <div v-if="!school" class="community-intro">
      <img src="/art/pearl.webp" alt="" />
      <h3>遇见同校的每一滴水</h3>
      <p v-if="store.loading">正在读取学校信息…</p>
      <p v-else-if="store.campus?.syncedAt">还没识别到学校，请重新同步后再来看看。</p>
      <p v-else>同步学校后，来翻看同学的年度报告、送上新年祝福，看看校园热水榜。</p>
      <button v-if="!store.isLoggedIn" class="primary" @click="emit('login')">登录查看本校广场</button>
    </div>
    <template v-else>
      <nav class="nav-tabs" aria-label="校园广场选项">
        <button v-for="t in tabs" :key="t" :aria-pressed="tab === t" @click="chooseTab(t)">{{ t }}</button>
      </nav>
      <CommunityBoard v-if="tab === '热水榜'" :busy="busy" @like="like($event, true)" />
      <template v-else>
        <div v-if="tab === '公开报告'" class="bar">
          <button :aria-pressed="sort === 'latest'" @click="sort = 'latest'">最新</button>
          <button :aria-pressed="sort === 'popular'" @click="sort = 'popular'">最多赞</button>
          <button v-if="store.isLoggedIn" :aria-pressed="sort === 'mine'" @click="sort = 'mine'">
            我发布的
          </button>
        </div>
        <div v-else class="bar">
          <button :aria-pressed="scope === 'all' && !thread" @click="openThread()">全校期许</button>
          <button
            v-if="thread || reportId"
            class="thread"
            :aria-pressed="scope === 'all' && !!thread"
            @click="thread ? (scope = 'all') : resetThread()"
          >
            {{ thread ? thread.name + ' 的报告' : '当前报告' }}
          </button>
          <button v-if="store.isLoggedIn" :aria-pressed="scope === 'mine'" @click="scope = 'mine'">
            我的发布
          </button>
          <button v-if="admin" :aria-pressed="scope === 'review'" @click="scope = 'review'">举报</button>
          <button class="reload" aria-label="刷新留言" @click="refresh()"><Icon name="sync" /></button>
        </div>
        <DanmakuRiver
          v-if="publicWall && !thread"
          :items="river"
          :active="active"
          :still="still"
          wall
          @locate="locate"
        />
        <form v-if="publicWall" class="compose" @submit.prevent="send">
          <small id="message-help">{{ store.customNickname || store.mobile }} · 本校可见</small>
          <small>{{ draft.length }}/{{ limit }}</small>
          <div>
            <input
              v-model="draft"
              aria-describedby="message-help"
              :maxlength="limit"
              :disabled="busy"
              :aria-label="thread ? '报告评论' : '新年期许'"
              :placeholder="thread ? '给这份报告留句话…' : '新的一年，我希望…'"
            />
            <button class="primary" :disabled="busy || !draft.trim() || draft.length > limit" type="submit">
              发送
            </button>
          </div>
        </form>
        <div class="social-list" :aria-busy="loading">
          <div v-if="error" class="blank" role="status">
            <p>{{ error }}</p>
            <button @click="refresh()">重新加载</button>
          </div>
          <template v-else-if="tab === '公开报告'">
            <p v-if="!posts.length" class="blank">
              {{ loading ? '加载中…' : '还没有公开报告，来分享本校第一份年度回顾吧。' }}
            </p>
            <ReportGallery
              v-else
              :posts="posts"
              :busy="busy"
              :confirming="pending"
              @like="like($event, true)"
              @comment="openThread"
              @withdraw="confirmAction($event, '撤回')"
              @cancel="pending = ''"
            />
          </template>
          <div v-else class="messages">
            <p v-if="!messages.length" class="blank">
              {{
                loading
                  ? '加载中…'
                  : scope === 'review'
                    ? '暂无待处理的举报'
                    : scope === 'mine'
                      ? '还没有发布过期许或评论'
                      : thread
                        ? '给这份报告写下第一条评论吧。'
                        : '写下你对 ' + nextYear + ' 年的第一份期许吧。'
              }}
            </p>
            <article
              v-for="m in messages"
              :key="m.id"
              :id="'msg-' + m.id"
              tabindex="-1"
              :class="{ highlighted: highlighted === m.id }"
            >
              <Avatar :avatar-key="m.avatarKey" />
              <div>
                <div class="byline">
                  <strong>{{ m.nickname }}</strong
                  ><time>{{ time.format(new Date(m.createdAt)) }}</time>
                </div>
                <p>{{ m.text }}</p>
                <div class="actions">
                  <button class="love" :aria-pressed="m.liked" :disabled="busy" @click="like(m)">
                    <Icon name="heart" />赞 {{ m.likes }}
                  </button>
                  <a v-if="m.reportId && scope !== 'all'" :href="'/report/' + m.reportId">原报告</a>
                  <button v-if="m.mine || admin" @click="confirmAction(m.id, '删除')">
                    {{ pending === '删除' + m.id ? '确认删除' : '删除' }}
                  </button>
                  <button v-if="scope === 'review'" @click="confirmAction(m.id, '保留')">
                    {{ pending === '保留' + m.id ? '确认保留' : '保留' }}
                  </button>
                  <button
                    v-else-if="!m.mine && !admin"
                    :disabled="m.flagged"
                    @click="confirmAction(m.id, '举报')"
                  >
                    {{ m.flagged ? '已举报' : pending === '举报' + m.id ? '确认举报' : '举报' }}
                  </button>
                  <button v-if="pending.endsWith(m.id)" @click="pending = ''">取消</button>
                </div>
              </div>
            </article>
          </div>
          <button v-if="more && !error" class="load-more" :disabled="loading" @click="nextPage">
            {{ loading ? '加载中…' : '加载更多' }}
          </button>
        </div>
      </template>
    </template>
  </section>
</template>
<style scoped>
:global(html:has(.plaza)) {
  scroll-snap-type: none;
}
@media (min-width: 761px) and (pointer: fine) {
  :global(.plaza-topbar::before) {
    backdrop-filter: blur(16px);
  }
}
.plaza {
  width: calc(100% - 2 * var(--gutter));
  max-width: 1480px;
  padding: clamp(108px, 13dvh, 138px) 0 56px;
  margin: 0 auto;
  overflow: visible;
}
.square-head,
.campus-heading,
.campus-caption,
.nav-tabs,
.bar,
.byline,
.actions,
.compose,
.compose > div {
  display: flex;
  align-items: center;
}
.square-head {
  justify-content: space-between;
  gap: 14px;
}
.campus-heading {
  min-width: 0;
  gap: 18px;
  flex-wrap: wrap;
}
#square-heading {
  font-size: clamp(30px, 3vw, 46px);
  letter-spacing: 0;
}
#square-heading:focus {
  outline: none;
}
.campus-caption {
  color: var(--muted);
  gap: 5px;
  font-size: 15px;
  overflow-wrap: anywhere;
}
.campus-caption .icon {
  width: 16px;
}
.community-intro,
.blank {
  text-align: center;
  color: var(--muted);
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 14px;
  min-height: 50dvh;
}
.community-intro {
  max-width: 530px;
  margin: 0 auto;
  min-height: 65dvh;
}
.community-intro img {
  width: 118px;
}
.community-intro h3 {
  margin: 0;
  color: var(--ink);
  font-size: clamp(22px, 3vw, 30px);
}
.community-intro button {
  margin-top: 8px;
}
.nav-tabs {
  margin-top: 20px;
  border-bottom: 1px solid var(--inkline);
  gap: clamp(24px, 3vw, 50px);
}
.nav-tabs button {
  position: relative;
  font-size: clamp(17px, 1.5vw, 21px);
  min-height: 52px;
  color: var(--muted);
}
.nav-tabs [aria-pressed='true'] {
  color: var(--blue);
}
.nav-tabs [aria-pressed='true']::after {
  content: '';
  position: absolute;
  inset: auto 0 -1px;
  height: 3px;
  background: var(--blue);
  border-radius: 4px;
}
.bar {
  gap: 6px;
  padding: 16px 0;
  flex-wrap: wrap;
}
.bar button {
  font-size: 14px;
  min-height: 36px;
  border-radius: 20px;
  padding: 0 16px;
  color: var(--muted);
}
.bar button[aria-pressed='true'] {
  background: var(--ice);
  color: var(--dark);
}
.bar .reload {
  margin-left: auto;
  padding-inline: 8px;
}
.bar .thread {
  max-width: 100%;
  overflow-wrap: anywhere;
  white-space: normal;
}
.social-list {
  text-align: left;
}
.messages {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr));
  gap: 14px;
}
.messages article {
  display: flex;
  gap: 12px;
  padding: 18px 18px 10px;
  border-radius: 20px;
  background: var(--foam);
  border: 1px solid var(--inkline);
  font-size: 15px;
  overflow-wrap: anywhere;
  scroll-margin-top: 110px;
  transition: background 0.28s;
}
.messages article.highlighted {
  background: var(--sky);
  box-shadow: inset 0 0 0 2px var(--current);
}
article > div {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.byline {
  justify-content: space-between;
  gap: 10px;
}
.byline strong,
.messages article p,
.compose input {
  font-family: var(--font-user);
}
.byline time,
.compose small {
  white-space: nowrap;
  color: var(--muted);
  font-size: 12px;
}
#message-help {
  max-width: calc(100% - 60px);
  white-space: normal;
  overflow-wrap: anywhere;
}
.messages article p {
  margin: 6px 0 8px;
  line-height: 1.7;
}
.actions {
  gap: 16px;
  flex-wrap: wrap;
  margin-top: auto;
}
.actions button,
.actions a {
  gap: 5px;
  min-height: 34px;
  color: var(--muted);
  font-size: 13px;
}
.plaza :deep(.love[aria-pressed='true']) {
  color: #d53b65;
}
.plaza :deep(.love[aria-pressed='true'] .icon) {
  fill: currentColor;
}
.compose {
  flex-wrap: wrap;
  gap: 6px;
  justify-content: space-between;
  margin: 18px 0 24px;
}
.compose > div {
  width: 100%;
  gap: 10px;
}
.compose input:not([type]) {
  margin: 0;
  flex: 1;
  border-radius: 24px;
  padding: 0 18px;
  background: var(--white);
}
.load-more {
  display: flex;
  margin: 24px auto 0;
  color: var(--blue);
  min-width: 100px;
}
@media (max-width: 760px) {
  .plaza {
    width: calc(100% - 32px);
    padding: 80px 0 32px;
  }
  .campus-heading {
    gap: 4px;
    flex-direction: column;
    align-items: flex-start;
  }
  .campus-caption {
    font-size: 12px;
  }
  .square-head :deep(button) {
    min-height: 38px;
    padding-inline: 13px;
    font-size: 13px;
  }
  .nav-tabs {
    margin-top: 10px;
    gap: 24px;
  }
  .nav-tabs button {
    font-size: 16px;
    min-height: 46px;
  }
  .bar {
    padding: 10px 0;
    gap: 3px;
  }
  .bar button {
    font-size: 13px;
    padding: 0 10px;
  }
  .messages article {
    padding: 14px 12px 6px;
    gap: 8px;
    --avatar-size: 28px;
  }
  .messages {
    gap: 10px;
  }
  .compose {
    margin: 10px 0 16px;
  }
  .compose .primary {
    padding-inline: 16px;
    min-height: 44px;
  }
  .compose input:not([type]) {
    height: 44px;
  }
}
</style>
