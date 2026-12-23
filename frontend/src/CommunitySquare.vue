<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount, nextTick } from 'vue'
import { type CommunityPost, useWaterprintStore } from './stores/waterprint'
import { REPORT_YEAR } from './report'
import Avatar from './Avatar.vue'
import Icon from './Icon.vue'
import CommunityBoard from './CommunityBoard.vue'
import DanmakuRiver from './DanmakuRiver.vue'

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
const tabs = ['新年期许', '公开报告', '热水榜'] as const
const tab = ref<(typeof tabs)[number]>('新年期许')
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
const list = ref<HTMLElement>()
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
  thread.value = id ? { id, name: name || '水迹同学' } : undefined
  tab.value = '新年期许'
}
function resetThread() {
  if (props.reportId) openThread(props.reportId, props.author)
  else openThread()
}
watch(
  () => props.reportId,
  () => openThread(),
)
watch([school, () => store.profile.id], () => {
  openThread()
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
    if (list.value) list.value.scrollTop = 0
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
    if (list.value) list.value.scrollTop = 0
    if (list.value) {
      const own = messages.value.find((item) => item.mine && item.text === text)
      if (own) locate(own.id)
    }
  })
}
function like(item: Message | CommunityPost, isPost = false) {
  void act(async () => {
    const url = '/community/' + (isPost ? '' : 'messages/') + item.id + '/like'
    const state = await store.request<{ likes: number; liked: boolean }>(url, {
      method: item.liked ? 'DELETE' : 'POST',
    })
    Object.assign(item, state)
    if (isPost && sort.value === 'popular') await refresh()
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
  <section id="community" class="scene plaza">
    <div class="spread">
      <div class="square-lead" data-stars="stream" data-brightness="0">
        <div class="campus-heading">
          <h2 tabindex="-1" id="square-heading">校园广场</h2>
          <span v-if="school" class="campus-caption"><Icon name="map" />{{ school }}</span>
        </div>
        <DanmakuRiver
          @locate="locate"
          :items="river"
          :active="active"
          :still="still"
          :wall="!!school && publicWall && !thread"
        />
        <div class="row"><slot /></div>
      </div>
      <div v-if="!school" class="community-intro">
        <p>写给 {{ nextYear }} 的一句话</p>
        <h3>新的一年，你期待什么？</h3>
        <p v-if="store.loading">正在读取学校信息…</p>
        <p v-else-if="store.campus?.syncedAt">这次没能识别学校。重新同步后，就能和同校同学分享期许。</p>
        <p v-else>同步账单后即可进入本校广场，写下新年期许，看看同学们的年度报告和热水榜。</p>
        <button v-if="!store.isLoggedIn" class="outline" @click="emit('login')">登录查看本校广场</button>
      </div>
      <div v-else class="social">
        <div class="nav-tabs" role="group" aria-label="校园广场">
          <button v-for="t in tabs" :key="t" :aria-pressed="tab === t" @click="chooseTab(t)">{{ t }}</button>
        </div>
        <CommunityBoard v-if="tab === '热水榜'" />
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
          <div ref="list" class="social-list" :aria-busy="loading" @keydown.esc="pending = ''">
            <div v-if="error" class="blank" role="status">
              <p>{{ error }}</p>
              <button @click="refresh()">重新加载</button>
            </div>
            <template v-else-if="tab === '公开报告'">
              <p v-if="!posts.length" class="blank">{{ loading ? '加载中…' : '还没有公开的报告' }}</p>
              <article v-for="p in posts" :key="p.id">
                <Avatar :avatar-key="p.avatarKey" />
                <div>
                  <a :href="'/report/' + p.id"
                    ><strong>{{ p.nickname }}</strong> · {{ p.summary.personality?.name }}
                    <p>{{ p.year }} 年 · {{ p.summary.totalUsageCount }} 笔热水账单 ↗</p></a
                  >
                  <div class="actions">
                    <button :aria-pressed="p.liked" :disabled="busy" @click="like(p, true)">
                      <Icon name="heart" />赞 {{ p.likes }}
                    </button>
                    <button @click="openThread(p.id, p.nickname)">评论 {{ p.messages }}</button>
                    <button v-if="p.mine" @click="confirmAction(p.id, '撤回')">
                      {{ pending === '撤回' + p.id ? '确认撤回' : '撤回' }}
                    </button>
                    <button v-if="pending === '撤回' + p.id" @click="pending = ''">取消</button>
                  </div>
                </div>
              </article>
            </template>
            <template v-else>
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
                    <button :aria-pressed="m.liked" :disabled="busy" @click="like(m)">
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
            </template>
            <button v-if="more && !error" class="full" :disabled="loading" @click="nextPage">加载更多</button>
          </div>
          <form v-if="publicWall" class="compose" @submit.prevent="send">
            <small id="message-help">{{ thread ? '本校可见' : '本校可见 · 留言将随机飘过广场' }}</small>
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
        </template>
      </div>
    </div>
  </section>
</template>
<style scoped>
#square-heading:focus {
  outline: none;
}
.square-lead .row:empty {
  display: none;
}

.community-intro {
  padding: clamp(16px, 4vw, 50px);
  border-top: 1px solid var(--edge);
  border-bottom: 1px solid var(--edge);
  color: var(--muted);
  line-height: 1.8;
}
.community-intro h3 {
  color: var(--ink);
  font: 650 clamp(21px, 2vw, 30px) / 1.5 var(--font-display);
  margin: 8px 0;
}
.community-intro .outline {
  margin-top: 20px;
}
.campus-heading {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.campus-heading h2 {
  font-size: clamp(36px, 3.9vw, 56px);
  letter-spacing: 0;
}
.campus-caption {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  border-radius: 16px;
  color: var(--dark);
  background: var(--mist);
  padding: 5px 12px;
  font-size: 14px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.campus-caption .icon {
  width: 16px;
  height: 16px;
}
@media (max-width: 760px) {
  .campus-heading {
    justify-content: center;
    gap: 6px 10px;
  }
  .campus-caption {
    padding: 4px 9px;
    font-size: 12px;
  }
  .community-intro {
    font-size: 14px;
  }
  .community-intro .outline {
    margin-top: 10px;
  }
}
.plaza .spread {
  width: min(87%, 1130px);
  gap: clamp(28px, 6vw, 96px);
  grid-template-columns: minmax(0, 1fr) minmax(360px, 1fr);
}
.square-lead,
.social,
.social-list,
article > div {
  min-width: 0;
}
.square-lead .row {
  align-items: center;
  margin-top: 18px;
}
.square-lead :deep(.replay) {
  margin: 0 0 0 8px;
}
.social {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: clamp(374px, 68dvh, 668px);
  text-align: left;
}
.nav-tabs,
.bar,
.byline,
.actions,
.compose,
.compose > div {
  display: flex;
  align-items: center;
  gap: 16px;
}
.nav-tabs {
  border-bottom: 1px solid var(--edge);
  gap: clamp(12px, 2vw, 32px);
}
.nav-tabs button {
  position: relative;
  font-size: clamp(17px, 1.5vw, 21px);
  min-height: 54px;
  color: var(--muted);
}
.nav-tabs [aria-pressed='true']:after {
  content: '';
  position: absolute;
  inset: auto 0 -1px;
  height: 3px;
  background: var(--blue);
  border-radius: 4px;
}
.social button[aria-pressed='true'],
.actions a:hover,
.social-list a:hover {
  color: var(--blue);
}
.social button[aria-pressed='true'] .icon {
  fill: var(--blue);
}
.bar button,
.actions button,
.actions a,
.compose small,
.byline time {
  color: var(--muted);
  font-size: 13px;
}
.bar {
  gap: 13px;
  min-height: 42px;
}
.bar .thread {
  min-width: 0;
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.bar .reload {
  margin-left: auto;
  min-width: 32px;
}
.social-list {
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--edge) transparent;
  flex: 1;
  border-block: 1px solid var(--inkline);
  background: linear-gradient(120deg, var(--glass), transparent);
}
.social-list article {
  display: flex;
  gap: 12px;
  padding: 14px 8px 6px 0;
  font-size: 15px;
  overflow-wrap: anywhere;
}
article + article {
  border-top: 1px solid var(--inkline);
}
article > div {
  flex: 1;
}
.byline {
  gap: 7px;
}
.byline strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.byline time {
  margin-left: auto;
  white-space: nowrap;
  font-size: 12px;
}
.byline small {
  color: var(--blue);
  white-space: nowrap;
}
.social-list p {
  margin-top: 3px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.actions {
  gap: 16px;
  flex-wrap: wrap;
}
.actions button {
  min-height: 34px;
  gap: 5px;
}
.social-list .blank {
  height: 100%;
  display: grid;
  align-content: center;
  justify-items: center;
  margin: 0;
  text-align: center;
  color: var(--muted);
  font-size: 15px;
  padding: 10px;
}
.compose {
  margin: 0;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px;
}
.social-list article {
  transition: background 0.28s;
  border-radius: 12px;
  padding-inline: 8px;
}
.social-list article.highlighted {
  background: var(--sky);
  box-shadow: inset 3px 0 var(--current);
}
.compose {
  margin-top: 12px;
  gap: 8px;
}
.compose small {
  font-size: 12px;
}
.compose > div {
  width: 100%;
  gap: 8px;
}
.compose input:not([type]) {
  min-width: 0;
  margin: 0;
  flex: 1;
  height: 46px;
  border: 1px solid var(--edge);
  background: var(--foam);
  border-radius: 24px;
  padding: 0 16px;
  font-size: 16px;
}
.compose .primary {
  min-height: 46px;
}
@media (max-width: 760px) {
  .plaza {
    padding-block: max(66px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-bottom));
  }
  .plaza .spread {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    width: min(89%, 500px);
  }
  .square-lead h2 {
    font-size: clamp(29px, 4.6dvh, 40px);
  }
  .square-lead .row {
    margin-top: 0;
  }
  .square-lead :deep(.row button) {
    font-size: 14px;
    min-height: 40px;
    padding-inline: 14px;
  }
  .plaza .spread:has(.social) {
    height: max(420px, calc(100dvh - 66px - max(14px, env(safe-area-inset-bottom))));
    grid-template-rows: auto minmax(0, 1fr);
  }
  .social {
    height: 100%;
  }
  .nav-tabs {
    gap: 24px;
    justify-content: center;
  }
  .nav-tabs button {
    min-height: 42px;
    font-size: 16px;
  }
  .bar {
    min-height: 36px;
  }
  .bar button {
    min-height: 36px;
  }
  .compose .primary {
    min-height: 42px;
    font-size: 14px;
    padding-inline: 14px;
  }
  .compose input:not([type]) {
    height: 42px;
  }
  .social-list article {
    padding: 9px 6px 3px;
  }
  .social-list {
    --avatar-size: 27px;
  }
  .compose {
    margin-top: 7px;
    gap: 5px;
  }
  .actions {
    gap: 12px;
  }
}
@media (max-height: 645px) and (max-width: 760px) {
  .plaza .spread {
    gap: 6px;
  }
  .square-lead h2 {
    font-size: 26px;
  }
}
</style>
