<script setup lang="ts">
import { provide, computed, ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import Icon from './Icon.vue'
import { useDrops } from './drops'
import WaterScene from './WaterScene.vue'
import StoryParticles from './StoryParticles.vue'
import PriceEditor from './PriceEditor.vue'
import { defaultNickname, useWaterprintStore, type Report, type UsageRecord } from './stores/waterprint'
import {
  buildReport,
  deviceStats,
  createDemoRecords,
  REPORT_YEAR,
  reportRecords,
  receiptTotals,
  two,
  hasPlaces,
  hasDuration,
  waterFor,
} from './report'
import LoginFields from './LoginFields.vue'
import CommunitySquare from './CommunitySquare.vue'
import AvatarEditor from './AvatarEditor.vue'
import Avatar from './Avatar.vue'
import Ending from './Ending.vue'
import ProjectLink from './ProjectLink.vue'
import ProjectCard from './ProjectCard.vue'
import MascotScene from './MascotScene.vue'
import { compare, type Metric } from './ranking'
import LiquidLight from './LiquidLight.vue'
import Chapters from './Chapters.vue'
import CampusSync from './CampusSync.vue'
import ImportConsent from './ImportConsent.vue'
import Poster from './Poster.vue'
import ShareLink from './ShareLink.vue'

const store = useWaterprintStore()
const { supported, enabled: sound, toggleSound, interact, drop } = useDrops()
const scenes = ref<InstanceType<typeof Chapters>>()
const playing = ref(false)
const hidden = ref(document.hidden)
function visibility() {
  hidden.value = document.hidden
}
function handleTap(event: Event) {
  pauseReport(event)
  interact(event)
}
function pauseReport(event: Event) {
  if (event.target instanceof Element && event.target.closest('.playback')) return
  playing.value = false
}
function togglePlayback() {
  if (playing.value) {
    playing.value = false
    return
  }
  if (current.value === last.value) go(0, true)
  if (reportChapter.value === 'personality' && !scenes.value?.revealed) {
    showNotice('擦掉雾气或点「直接揭晓」后，再继续播放。')
    return
  }
  playing.value = true
}

const particles = ref<InstanceType<typeof StoryParticles>>()
const records = ref(createDemoRecords())
const report = ref(buildReport(records.value, 'demo', '水滴同学'))
const devices = computed(() => deviceStats(records.value))
const allChapters = [
  ['hero', '序章'],
  ['overview', '年度总览'],
  ['duration', '热水时长'],
  ['receipt', '热水小票'],
  ['ledger', '全年账单'],
  ['volume', '热水量对比'],
  ['peak', '特别的一天'],
  ['time', '热水时钟'],
  ['place', '校园足迹'],
  ['devices', '热水设备'],
  ['season', '月度潮汐'],
  ['personality', '年度水纹'],
  ['mascot', '用水人格'],
  ['closing', '尾声'],
]
const explicitDemo = ref(
  location.pathname === '/' && new URLSearchParams(location.search).get('demo') === '1',
)
const restoreError = ref('')
const awaitingPersonal = computed(
  () => store.isLoggedIn && !shared.value && report.value.source === 'demo' && !explicitDemo.value,
)
const startText = computed(() => {
  if (!awaitingPersonal.value) return '开始回顾'
  return restoreError.value ? '重新读取' : '同步趣智校园'
})
function startReport() {
  if (!awaitingPersonal.value) go(1)
  else if (restoreError.value) restorePersonal()
  else open('sync')
}
const chapters = computed(() =>
  awaitingPersonal.value
    ? allChapters.slice(0, 1)
    : allChapters.filter(
        ([id]) =>
          (id !== 'place' || hasPlaces(report.value)) &&
          (id !== 'devices' || !!devices.value.length) &&
          (id !== 'ledger' || !!records.value.length) &&
          (id !== 'duration' || hasDuration(report.value)) &&
          (id !== 'receipt' || !!receiptTotals(report.value)) &&
          (id !== 'volume' || !!waterFor(report.value)) &&
          (id !== 'time' || !!report.value.hourStats?.some((h) => h.count)),
      ),
)
const current = ref(0),
  still = ref(matchMedia('(prefers-reduced-motion: reduce)').matches)
const last = computed(() => chapters.value.length - 1)
const communityOpen = ref(location.hash === '#community')
const reportChapter = computed(() => chapters.value[current.value]?.[0] || 'hero')
provide('comparison', (metric: Metric) =>
  shared.value ? undefined : compare(store.rankings, report.value, metric),
)
watch(
  () => store.campus?.school,
  () => store.loadRankings(),
  { immediate: true },
)
const activeChapter = computed(() => (communityOpen.value ? 'community' : reportChapter.value))
const version = ref(0),
  activeId = ref(''),
  shared = ref(false)
const heroName = computed(() =>
  shared.value || report.value.source === 'demo' ? report.value.nickname : store.profile.nickname,
)
const source = computed(() =>
  awaitingPersonal.value
    ? store.loading
      ? '读取中'
      : store.campus?.syncedAt
        ? '暂无记录'
        : '待同步'
    : report.value.source === 'demo'
      ? '示例数据'
      : report.value.source === 'qzxy'
        ? '趣智校园'
        : '本地记录',
)
const phone = ref(''),
  code = ref(''),
  password = ref(''),
  passwordMode = ref(false),
  nickname = ref(''),
  signature = ref(''),
  busy = ref(false)
const notice = ref(''),
  hint = ref('')
const panels = {
  menu: '章节目录',
  consent: '数据授权与隐私保护协议',
  project: '水迹 · GitHub',
  login: '登录与授权',
  profile: '个人资料',
  price: '调整水价',
  sync: '同步趣智校园',
  share: '我的年度报告',
  buddy: '我的用水人格卡',
  link: '分享报告',
  publish: '发布到校园广场',
}
type Panel = keyof typeof panels
const panel = ref<Panel>(),
  modal = ref<HTMLDialogElement>()
const follow = ref<Panel>()
const consent = ref(false)
const readingPolicy = ref(false)
function readPolicy(show: boolean) {
  if (busy.value) return
  readingPolicy.value = show
  nextTick(() => {
    if (!modal.value) return
    modal.value.scrollTop = 0
    modal.value
      .querySelector<HTMLElement>(show ? '#panel-title' : '#login-agreement')
      ?.focus({ preventScroll: true })
  })
}
function agreeToImport() {
  if (readingPolicy.value) {
    consent.value = true
    readPolicy(false)
    return
  }
  if (panel.value !== 'consent') return
  consent.value = true
  open('sync')
}
const cooldown = ref(0)
const phoneValid = computed(() => /^1[3-9]\d{9}$/.test(phone.value))
let countdown = 0
function toggleMotion() {
  still.value = !still.value
}
function triggerRipple() {
  drop(true)
  particles.value?.splash()
}
function showPersonal() {
  if (!store.personal.length) return
  useReport(
    buildReport(store.personal, 'qzxy', store.profile.nickname, store.campus?.price ?? undefined),
    store.personal,
  )
}
function viewPersonal() {
  communityOpen.value = false
  showPersonal()
  history.replaceState(null, '', '/')
  go(0)
}
async function restorePersonal(signal?: AbortSignal) {
  const before = version.value
  restoreError.value = ''
  try {
    if (
      (await store.loadSaved(signal)) &&
      before === version.value &&
      awaitingPersonal.value &&
      location.pathname === '/'
    )
      showPersonal()
  } catch (error) {
    if (!signal?.aborted) {
      restoreError.value = (error as Error).message
      if (!store.isLoggedIn) showNotice('登录已过期，请重新登录。')
    }
  }
}
function showDemo() {
  communityOpen.value = false
  explicitDemo.value = true
  const demo = createDemoRecords()
  useReport(buildReport(demo, 'demo', '水滴同学'), demo)
  history.replaceState(null, '', '/?demo=1')
  go(0)
}
let timeout = 0
function showNotice(s: string) {
  clearTimeout(timeout)
  notice.value = s
  timeout = window.setTimeout(() => (notice.value = ''), 3400)
}
function open(name: Panel) {
  playing.value = false
  notice.value = ''
  hint.value = ''
  if (name === 'publish' && !communityOpen.value) return
  if (name === 'publish' && store.isLoggedIn && !store.campus?.school) {
    showNotice('暂未识别学校，请先更新学校和账单。')
    return
  }
  if (name === 'sync' && store.isLoggedIn && !consent.value) {
    name = 'consent'
  }
  if ((name === 'publish' || name === 'sync') && !store.isLoggedIn) {
    follow.value = name
    name = 'login'
  } else follow.value = undefined
  nickname.value = store.customNickname
  signature.value = store.profile.signature || ''
  panel.value = name
  modal.value?.showModal()
  nextTick(() => {
    if (!modal.value) return
    modal.value.scrollTop = 0
    modal.value
      .querySelector<HTMLElement>(
        name === 'project' || name === 'consent' || name === 'profile' || name === 'sync' || name === 'link'
          ? '#panel-title'
          : 'input:not([hidden]), .directory button[aria-current]',
      )
      ?.focus({ preventScroll: true })
  })
}
function close() {
  if (['#sync', '#login'].includes(location.hash))
    history.replaceState(null, '', location.pathname + location.search)
  loginRequest?.abort()
  consent.value = false
  readingPolicy.value = false
  follow.value = undefined
  modal.value?.close()
  panel.value = undefined
  code.value = ''
  password.value = ''
  passwordMode.value = false
  hint.value = ''
}
function logout() {
  store.logout()
  close()
}
watch(
  () => store.isLoggedIn,
  (logged) => {
    if (logged) return
    restoreError.value = ''
    pendingId = ''
    phone.value = ''
    explicitDemo.value = false
    if (panel.value && panel.value !== 'login') close()
    if (!shared.value && report.value.source === 'qzxy') {
      const demo = createDemoRecords()
      useReport(buildReport(demo, 'demo', '水滴同学'), demo)
      go(0, true)
    }
  },
)
function enterCommunity() {
  if (communityOpen.value) return
  history.replaceState(null, '', '#' + reportChapter.value)
  history.pushState({ fromReport: true }, '', '#community')
  routeChanged()
}
function returnToReport() {
  if (history.state?.fromReport) {
    history.back()
  } else {
    history.replaceState(null, '', '#' + reportChapter.value)
    routeChanged()
  }
}
function routeChanged() {
  const wasOpen = communityOpen.value
  communityOpen.value = location.hash === '#community'
  if (wasOpen === communityOpen.value) {
    openSyncLink()
    return
  }
  if (panel.value) close()
  notice.value = ''
  nextTick(() => {
    if (communityOpen.value) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      document.getElementById('square-heading')?.focus({ preventScroll: true })
    } else {
      const index = chapters.value.findIndex(([key]) => '#' + key === location.hash)
      go(Math.max(0, index), true)
      document.querySelector<HTMLButtonElement>('.campus')?.focus({ preventScroll: true })
    }
  })
}
function go(i: number, instant = false) {
  if (communityOpen.value) return
  if (panel.value) close()
  const target = document.getElementById(chapters.value[i]?.[0])
  if (!target) return
  target.scrollIntoView({ behavior: instant || still.value ? 'instant' : 'smooth' })
  if (instant || still.value) scroll()
  history.replaceState(null, '', '#' + target.id)
}
function scroll() {
  if (communityOpen.value) return
  let i = 0
  chapters.value.forEach(([id], index) => {
    const el = document.getElementById(id)
    if (el && el.getBoundingClientRect().top <= innerHeight * 0.44) i = index
  })
  current.value = i
}
function keys(e: KeyboardEvent) {
  if (
    communityOpen.value ||
    e.defaultPrevented ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    panel.value ||
    document.querySelector('dialog[open]') ||
    (e.target as HTMLElement).closest('input,textarea,select,[role=slider]')
  )
    return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    playing.value = false
    e.preventDefault()
    go(current.value + (e.key === 'ArrowDown' ? 1 : -1))
  }
}
function useReport(value: Report, list: UsageRecord[], id = '') {
  if (value.year !== REPORT_YEAR) throw new Error('仅支持 2026 年的热水报告。')
  current.value = 0
  report.value = value
  records.value = list
  version.value++
  activeId.value = id
  shared.value = Boolean(id)
  if (!id && (location.pathname !== '/' || (value.source !== 'demo' && explicitDemo.value)))
    history.replaceState(null, '', communityOpen.value ? '/#community' : '/')
  if (value.source !== 'demo') explicitDemo.value = false
  if (id)
    nextTick(() =>
      go(
        Math.max(
          0,
          chapters.value.findIndex(([key]) => '#' + key === location.hash),
        ),
        true,
      ),
    )
}
function accept(data: UsageRecord[], invalid = 0, price?: number) {
  if (!consent.value) return
  const subset = reportRecords(data)
  useReport(buildReport(subset, 'qzxy', store.profile.nickname, price), subset)
  close()
  go(0)
  showNotice(
    '已读取 ' +
      REPORT_YEAR +
      ' 年的 ' +
      subset.length +
      ' 条记录' +
      (subset.length < data.length ? '，其他年份已略过' : '') +
      (invalid ? '，另有 ' + invalid + ' 条日期无效' : ''),
  )
}
async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  hint.value = ''
  try {
    await action()
  } catch (e) {
    const msg = (e as Error).message
    if (panel.value) hint.value = msg
    else showNotice(msg)
  } finally {
    busy.value = false
  }
}
const sending = ref(false)
let loginRequest: AbortController | undefined
watch(consent, (allowed) => {
  if (!allowed) code.value = ''
})
function sendCode() {
  if (!consent.value || readingPolicy.value || !phoneValid.value || busy.value || cooldown.value > 0) return
  run(async () => {
    const sentTo = phone.value
    sending.value = true
    code.value = ''
    try {
      const res = await store.requestCode(sentTo, consent.value)
      if (phone.value !== sentTo) return
      clearInterval(countdown)
      cooldown.value = res.cooldown
      countdown = window.setInterval(() => {
        if (--cooldown.value <= 0) clearInterval(countdown)
      }, 1000)
      if (panel.value === 'login') {
        hint.value = '已发送，请查看趣智校园的短信。'
        modal.value?.querySelector<HTMLInputElement>('#otp')?.focus()
      }
    } finally {
      sending.value = false
    }
  })
}
watch(phone, () => {
  clearInterval(countdown)
  cooldown.value = 0
  code.value = ''
  hint.value = ''
})
watch(passwordMode, () => {
  code.value = ''
  password.value = ''
  hint.value = ''
})
watch(code, (value) => {
  if (!passwordMode.value && value.length === 6) signIn()
})
function signIn() {
  const byPassword = passwordMode.value
  if (
    panel.value !== 'login' ||
    !consent.value ||
    readingPolicy.value ||
    !phoneValid.value ||
    busy.value ||
    (byPassword ? !password.value.trim() : !/^\d{6}$/.test(code.value))
  )
    return
  loginRequest = new AbortController()
  const { signal } = loginRequest
  run(async () => {
    try {
      const request = store.login(
        phone.value,
        byPassword ? { password: password.value } : { code: code.value },
        signal,
        consent.value,
      )
      password.value = ''
      await request
    } catch (error) {
      if (signal.aborted) return
      code.value = ''
      modal.value?.querySelector<HTMLInputElement>(byPassword ? '#password' : '#otp')?.focus()
      throw error
    }
    if (signal.aborted || panel.value !== 'login') return
    code.value = ''
    const target = follow.value
    await restorePersonal(signal)
    if (signal.aborted || panel.value !== 'login' || !store.isLoggedIn) return
    if (target) open(target)
    else if (
      (awaitingPersonal.value || communityOpen.value) &&
      !store.campus?.syncedAt &&
      !restoreError.value
    ) {
      open('sync')
    } else {
      close()
      if (communityOpen.value) return
      if (!shared.value && report.value.source === 'qzxy') {
        go(0, true)
        showNotice('已恢复你的 ' + store.personal.length + ' 条热水记录。')
      } else showNotice('已登录，可在个人资料中查看自己的报告。')
    }
  })
}
const profileChanged = computed(
  () =>
    (nickname.value.trim() || defaultNickname) !== store.profile.nickname ||
    signature.value.trim() !== (store.profile.signature || ''),
)
function saveProfile() {
  if (!profileChanged.value) return
  run(async () => {
    if (!(await store.saveProfile(nickname.value.trim() || defaultNickname, signature.value.trim()))) return
    pendingId = ''
    if (!shared.value && report.value.source !== 'demo') report.value.nickname = store.profile.nickname
    void store.loadRankings()
    close()
    showNotice('个人资料已保存。')
  })
}
function applyPrice(price: number | null) {
  if (shared.value || !records.value.length) return
  const before = version.value
  run(async () => {
    const source = report.value.source
    if (source === 'qzxy' && !(await store.savePrice(price))) return
    if (before !== version.value) return
    const revised = buildReport(records.value, source, heroName.value, price ?? undefined)
    if (revised.water && report.value.water) revised.water.flow = report.value.water.flow
    const target = waterFor(revised) ? 'volume' : receiptTotals(revised) ? 'receipt' : 'overview'
    useReport(revised, records.value)
    close()
    await nextTick()
    go(
      chapters.value.findIndex(([key]) => key === target),
      true,
    )
    showNotice(price ? '用水量和海报已更新，实付金额不变。' : '已恢复参考价。')
  })
}
function showBills(rows: UsageRecord[], invalid: number, price?: number) {
  restoreError.value = ''
  if (!rows.length) {
    // A project change can leave the account with no bills. Discard the previous school's view.
    if (!shared.value && report.value.source === 'qzxy') {
      const demo = createDemoRecords()
      useReport(buildReport(demo, 'demo', '水滴同学'), demo)
      go(0, true)
    }
    close()
    open('profile')
    hint.value = '已完成查询，趣智校园没有返回 2026 年的热水账单。'
    return
  }
  accept(rows, invalid, price)
}
watch(
  () => communityOpen.value,
  (isOpen) => {
    document.title = isOpen ? '校园广场 · 水迹 Waterprint' : '2026趣智校园年度报告 · 水迹 Waterprint'
    if (isOpen) void store.loadRankings()
  },
  { immediate: true },
)
let pendingId = ''
function setFlow(value: number) {
  if (report.value.water && !activeId.value) {
    report.value.water.flow = value
    pendingId = ''
  }
}
watch(version, () => (pendingId = ''))
function publish() {
  if (!communityOpen.value || panel.value !== 'publish' || activeId.value || report.value.source === 'demo')
    return
  const revision = version.value
  run(async () => {
    const id = pendingId || (await store.createReport({ ...report.value, nickname: heroName.value })).id
    if (!id) throw new Error('报告未保存，请重试。')
    if (revision !== version.value || panel.value !== 'publish' || !store.isLoggedIn) return
    pendingId = id
    await store.publishReport(id)
    if (revision !== version.value) return
    activeId.value = id
    if (panel.value === 'publish') open('link')
    void store.loadRankings()
    if (!panel.value) showNotice('报告已发布到校园广场')
  })
}
const linkOnly = ref('')
const revokePending = ref(false)
watch([version, heroName], () => {
  linkOnly.value = ''
})
watch(panel, () => {
  revokePending.value = false
})
async function createLink() {
  if (linkOnly.value) return linkOnly.value
  const revision = version.value
  const { id } = await store.request<{ id: string }>('/reports/links', {
    method: 'POST',
    body: JSON.stringify({ year: report.value.year, flow: report.value.water?.flow }),
  })
  if (revision !== version.value || !store.isLoggedIn) throw new Error('报告已更新，请重新生成。')
  linkOnly.value = id
  return id
}
function revokeLinks() {
  if (!revokePending.value) {
    revokePending.value = true
    return
  }
  run(async () => {
    await store.request('/reports/links/revoke', { method: 'POST' })
    linkOnly.value = ''
    revokePending.value = false
    showNotice('已撤回私享链接，广场发布的报告保持不变。')
  })
}
function withdrawn(id: string) {
  if (id === activeId.value) {
    if (shared.value) showDemo()
    else {
      activeId.value = ''
      pendingId = ''
    }
  }
  void store.loadRankings()
  showNotice('已撤回，旧分享链接已失效。')
}
function openSyncLink() {
  if (location.pathname !== '/' || panel.value) return
  if (location.hash === '#sync') open('sync')
  if (location.hash === '#login') open(store.isLoggedIn ? 'profile' : 'login')
}
watch([playing, current, hidden, communityOpen, version], (_, previous, cleanup) => {
  if (!playing.value) return
  if (
    communityOpen.value ||
    current.value >= last.value ||
    version.value !== previous[4] ||
    (reportChapter.value === 'personality' && !scenes.value?.revealed)
  ) {
    playing.value = false
    return
  }
  if (hidden.value || panel.value) return
  const timer = window.setTimeout(() => {
    if (document.querySelector('dialog[open]')) {
      playing.value = false
      return
    }
    go(current.value + 1)
    drop()
  }, 8000)
  cleanup(() => clearTimeout(timer))
})
onMounted(async () => {
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('wheel', pauseReport, { passive: true })
  window.addEventListener('touchmove', pauseReport, { passive: true })
  window.addEventListener('hashchange', routeChanged)
  window.addEventListener('scroll', scroll, { passive: true })
  window.addEventListener('resize', scroll)
  window.addEventListener('keydown', keys)
  if (store.isLoggedIn) {
    await restorePersonal()
    await nextTick()
  }
  const index = chapters.value.findIndex(([id]) => '#' + id === location.hash)
  openSyncLink()
  if (index >= 0 && !panel.value) go(index, true)
  scroll()
  const id = location.pathname.match(/^\/report\/([\w-]+)$/)?.[1]
  if (id) {
    try {
      const value = await store.getReport(id)
      if (!version.value) useReport(value, [], id)
    } catch {
      if (!version.value) showNotice('报告未公开或加载失败。')
    }
  }
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', visibility)
  window.removeEventListener('wheel', pauseReport)
  window.removeEventListener('touchmove', pauseReport)
  clearInterval(countdown)
  clearTimeout(timeout)
  window.removeEventListener('hashchange', routeChanged)
  window.removeEventListener('scroll', scroll)
  window.removeEventListener('resize', scroll)
  window.removeEventListener('keydown', keys)
})
</script>
<template>
  <div
    id="top"
    @click.capture="handleTap"
    @change.capture="interact"
    @pointerdown.capture="pauseReport"
    :class="['story', { still: still, away: communityOpen || current > 0 }]"
  >
    <LiquidLight :still="still || !!panel" :chapter="activeChapter" />
    <StoryParticles v-if="!communityOpen" ref="particles" :chapters="chapters" :still="still || !!panel" />
    <header class="topbar">
      <a class="brand" href="#top" @click.prevent="communityOpen ? returnToReport() : go(0)">
        <img src="/art/waterprint.svg" alt="" width="40" height="44" />
        <span>水迹</span> Waterprint
      </a>
      <nav aria-label="报告工具">
        <ProjectLink @info="open('project')" />
        <button v-if="communityOpen" class="campus" @click="returnToReport">返回报告</button>
        <button v-else class="campus" @click="enterCommunity">校园广场</button>
        <button
          class="account"
          :aria-label="store.isLoggedIn ? '编辑个人资料' : '趣智校园登录'"
          @click="open(store.isLoggedIn ? 'profile' : 'login')"
        >
          <Avatar
            v-if="store.isLoggedIn"
            :avatar-key="report.source === 'demo' && !awaitingPersonal ? null : store.profile.avatarKey"
          /><Icon v-else name="person" /><span :class="{ 'sign-in-label': !store.isLoggedIn }">{{
            store.isLoggedIn
              ? report.source === 'demo'
                ? '个人资料'
                : store.customNickname || '个人资料'
              : '登录'
          }}</span>
        </button>
      </nav>
    </header>
    <main v-show="!communityOpen" aria-label="年度报告">
      <section id="hero" class="hero">
        <WaterScene
          :still="still"
          :paused="communityOpen || current !== 0 || !!panel"
          @splash="triggerRipple"
          @drag="(x, y) => particles?.drag(x, y)"
        />
        <div class="intro-copy">
          <h1 aria-label="2026趣智校园年度报告">
            <span class="year">2026</span>趣智校园<br /><span>年度报告</span>
          </h1>
          <p v-if="awaitingPersonal" role="status">
            {{
              store.loading
                ? '正在读取热水记录…'
                : restoreError
                  ? '暂时无法读取已保存的记录'
                  : store.campus?.syncedAt
                    ? '趣智校园暂无 2026 年账单'
                    : '已登录，等待你授权读取 2026 年账单'
            }}
          </p>
          <p v-else-if="report.source === 'qzxy'">
            <b>{{ report.activeDays }}</b> 天 · <b>{{ report.totalUsageCount }}</b> 笔热水账单
          </p>
          <p v-else>
            <b>{{ report.activeDays }}</b> 天里，花洒开了 <b>{{ report.totalUsageCount }}</b> 次。
          </p>
          <button class="primary start" :disabled="awaitingPersonal && store.loading" @click="startReport">
            <Icon v-if="awaitingPersonal" name="sync" />{{ startText
            }}<Icon v-if="!awaitingPersonal" name="down" />
          </button>
        </div>
      </section>
      <Chapters
        ref="scenes"
        v-if="!awaitingPersonal"
        :key="'chapters-' + version"
        :report="report"
        :records="records"
        :devices="devices"
        @ledger="go(chapters.findIndex(([id]) => id === 'ledger'))"
        :active="activeChapter"
        :still="still"
        :published="!!activeId"
        @flow="setFlow"
        @price="open('price')"
        @poster="open('share')"
      />
      <MascotScene
        v-if="!awaitingPersonal"
        :key="'buddy-' + version"
        :report="report"
        :active="activeChapter === 'mascot'"
        @poster="open('buddy')"
      />
      <section v-if="!awaitingPersonal" id="closing" class="scene closing">
        <div class="farewell" data-stars="stream" data-brightness="0">
          <Ending :active="activeChapter === 'closing'" :still="still" :report="report" />
          <div class="closing-year">2026</div>
          <h2>水汽会散，<br />故事还长。</h2>
          <div class="row">
            <button class="primary" @click="open('share')"><Icon name="shine" />生成年度报告</button>
          </div>
          <button class="replay" @click="go(0)"><Icon name="loop" />再看一遍</button>
        </div>
      </section>
    </main>
    <main v-if="communityOpen" aria-label="校园广场">
      <CommunitySquare
        active
        :still="still"
        :report-id="shared ? '' : activeId"
        :author="heroName"
        @login="open('login')"
        @withdrawn="withdrawn"
        @notice="showNotice"
      >
        <button
          v-if="store.isLoggedIn && !store.loading && (!store.campus?.school || !store.personal.length)"
          class="primary"
          @click="open('sync')"
        >
          {{ store.campus?.syncedAt && !store.campus.school ? '重新同步学校' : '同步我的账单' }}
        </button>
        <button
          v-else-if="store.personal.length && (shared || report.source === 'demo')"
          class="primary"
          @click="viewPersonal"
        >
          查看我的报告
        </button>
        <button v-else-if="activeId && !shared" class="primary" @click="open('link')">分享报告</button>
        <button
          v-else-if="store.campus?.school && report.source !== 'demo' && !shared"
          class="primary"
          @click="open('publish')"
        >
          发布我的报告
        </button>
      </CommunitySquare>
    </main>
    <footer v-if="!communityOpen && chapters.length > 1" class="player">
      <div class="report-tools">
        <button class="directory-toggle" @click="open('menu')" aria-label="章节目录">
          <Icon name="menu" /><span>{{ chapters[current]?.[1] || '序章' }}</span>
        </button>
        <div class="playback">
          <button
            type="button"
            :aria-label="playing ? '暂停播放' : '自动播放'"
            :title="playing ? '暂停播放' : '自动播放 · 每页 8 秒'"
            :aria-pressed="playing"
            @click="togglePlayback"
          >
            <Icon :name="playing ? 'pause' : 'play'" />
          </button>
          <button
            v-if="supported"
            type="button"
            data-mute
            :aria-label="sound ? '关闭水滴音效' : '开启水滴音效'"
            :title="sound ? '关闭水滴音效' : '开启水滴音效'"
            :aria-pressed="sound"
            @click="toggleSound"
          >
            <Icon :name="sound ? 'volume' : 'mute'" />
          </button>
        </div>
      </div>
      <div class="track">
        <button
          v-for="([id, label], index) in chapters"
          :key="id"
          :aria-label="'前往' + label"
          :aria-current="index === current ? 'step' : undefined"
          :class="{ passed: index < current }"
          @click="go(index)"
        >
          <i></i>
        </button>
      </div>
      <div class="steps">
        <button class="round" :disabled="current === 0" aria-label="上一页" @click="go(current - 1)">
          <Icon name="prev" /></button
        ><span>{{ two(current + 1) }} / {{ two(chapters.length) }}</span
        ><button
          class="round"
          :aria-label="current === last ? '从头回顾' : '下一页'"
          @click="go(current === last ? 0 : current + 1)"
        >
          <Icon :name="current === last ? 'loop' : 'next'" />
        </button>
      </div>
    </footer>
    <button v-if="!communityOpen" class="origin" @click="open('sync')">
      {{ store.campus?.syncedAt ? '更新账单' : '同步我的账单' }} <span>{{ source }}</span>
    </button>
    <dialog
      ref="modal"
      :class="{
        'login-dialog': (panel === 'login' && !readingPolicy) || panel === 'project',
        'consent-dialog': panel === 'consent' || readingPolicy,
        'poster-dialog': panel === 'share' || panel === 'buddy',
      }"
      aria-labelledby="panel-title"
      @cancel.prevent="close"
      @click.self="close"
      @dragover.prevent
      @drop.prevent
    >
      <div v-if="panel" class="sheet">
        <button class="round close" aria-label="关闭" @click="close"><Icon name="close" /></button>
        <img
          v-if="(panel === 'login' && !readingPolicy) || panel === 'project'"
          class="login-mark"
          src="/art/waterprint.svg"
          alt=""
          width="40"
          height="44"
        />
        <img
          v-if="panel === 'consent' || readingPolicy"
          class="agreement-mark"
          src="/art/waterprint.svg"
          alt=""
          width="44"
          height="48"
        />
        <h2 id="panel-title" tabindex="-1">{{ readingPolicy ? panels.consent : panels[panel] }}</h2>
        <div v-if="panel === 'menu'" class="directory">
          <button
            v-for="([id, label], i) in chapters"
            :key="id"
            :aria-current="i === current ? 'step' : undefined"
            @click="go(i)"
          >
            {{ two(i + 1) }}　{{ label }}<Icon name="next" />
          </button>
          <button :aria-pressed="still" @click="toggleMotion">
            减少动态效果<span>{{ still ? '已开启' : '已关闭' }}</span>
          </button>
        </div>
        <ImportConsent
          v-else-if="panel === 'consent' || readingPolicy"
          :login="readingPolicy"
          :direct="store.importUntil > Date.now()"
          @agree="agreeToImport"
          @cancel="readingPolicy ? readPolicy(false) : close()"
        />
        <ProjectCard v-else-if="panel === 'project'" @notice="showNotice" />
        <PriceEditor
          v-else-if="panel === 'price'"
          :report="report"
          :records="records"
          :busy="busy"
          @apply="applyPrice"
        />
        <LoginFields
          v-else-if="panel === 'login'"
          v-model:consent="consent"
          @policy="readPolicy(true)"
          v-model:phone="phone"
          v-model:code="code"
          v-model:password="password"
          v-model:password-mode="passwordMode"
          :busy="busy"
          :sending="sending"
          :phone-valid="phoneValid"
          :cooldown="cooldown"
          :hint="hint"
          @send="sendCode"
          @login="signIn"
        />
        <form v-else-if="panel === 'profile'" @submit.prevent="saveProfile">
          <p v-if="hint" role="status">{{ hint }}</p>
          <div class="profile-phone">
            <img src="/art/waterprint.svg" alt="" width="38" height="42" />
            <div>
              趣智校园账号<strong>{{ store.mobile }}</strong>
            </div>
          </div>
          <AvatarEditor @notice="showNotice" />
          <label for="nickname">我的昵称</label>
          <input
            id="nickname"
            v-model="nickname"
            maxlength="24"
            autocomplete="nickname"
            placeholder="给自己取个昵称"
            aria-describedby="nickname-tip"
          />
          <label for="signature">个人签名 · 选填</label>
          <input
            id="signature"
            v-model="signature"
            maxlength="60"
            placeholder="给点开热水榜的同学留句话"
            aria-describedby="nickname-tip"
          />
          <p id="nickname-tip">
            签名在本校热水榜上可见，留空即可清除。昵称留空时显示“{{ defaultNickname }}”。
          </p>
          <button class="primary full save-profile" :disabled="busy || !profileChanged">
            {{ busy ? '保存中…' : '保存资料' }}
          </button>
          <dl class="account-info">
            <template v-if="store.campus?.school">
              <dt>学校</dt>
              <dd>{{ store.campus.school }}</dd>
            </template>
            <dt>2026 年账单</dt>
            <dd>
              {{
                store.loading
                  ? '读取中…'
                  : store.personal.length || store.campus?.syncedAt
                    ? store.personal.length + ' 条'
                    : '待同步'
              }}
            </dd>
            <template v-if="store.campus?.syncedAt">
              <dt>上次同步</dt>
              <dd>
                {{
                  new Date(store.campus.syncedAt).toLocaleString('zh-CN', {
                    timeZone: 'Asia/Shanghai',
                    hour12: false,
                  })
                }}
              </dd>
            </template>
          </dl>
          <p v-if="restoreError" role="status">{{ restoreError }}</p>
          <button
            v-if="store.personal.length && (shared || report.source !== 'qzxy')"
            type="button"
            class="primary full"
            @click="viewPersonal"
          >
            查看我的报告
          </button>
          <button type="button" class="outline full" :disabled="busy || store.loading" @click="open('sync')">
            <Icon name="sync" />{{ store.campus?.syncedAt ? '更新学校和账单' : '同步趣智校园' }}
          </button>
          <button v-if="report.source !== 'demo'" type="button" class="full" @click="showDemo">
            查看示例报告
          </button>
          <button type="button" class="full" :disabled="busy" @click="revokeLinks">
            {{ revokePending ? '确认撤回全部私享链接' : '撤回私享链接' }}
          </button>
          <button type="button" class="full" :disabled="busy" @click="logout">退出登录</button>
        </form>
        <CampusSync v-else-if="panel === 'sync' && consent" :consent="consent" auto @synced="showBills" />
        <div v-else-if="panel === 'publish'">
          <p>
            本校同学能在广场看到你的头像、昵称和签名。任何拿到分享链接的人都能查看“{{
              heroName
            }}”的热水使用日期与次数{{ hasPlaces(report) ? '、地点' : '' }}{{ waterFor(report) ? '、水量' : ''
            }}{{
              report.amountCount ? '、花费' : ''
            }}等统计信息。报告会参与本校排名。逐笔账单和设备名称仅自己可见。
          </p>
          <button class="primary full" :disabled="busy" @click="publish">确认公开发布</button>
        </div>
        <ShareLink
          v-else-if="panel === 'link' && (activeId || report.source === 'demo')"
          :id="activeId || undefined"
          @notice="showNotice"
        />
        <Poster
          v-else-if="panel === 'share' || panel === 'buddy'"
          :buddy="panel === 'buddy'"
          :report="report"
          :name="heroName"
          :link-id="activeId"
          :create-link="createLink"
          @notice="showNotice"
        />
        <p v-if="hint && panel !== 'login' && panel !== 'profile'" role="status">{{ hint }}</p>
        <div v-if="notice" role="status" class="toast">{{ notice }}</div>
      </div>
    </dialog>
    <div
      v-if="notice && !panel"
      role="status"
      class="toast"
      :class="{ 'community-notice': activeChapter === 'community' }"
    >
      {{ notice }}
    </div>
  </div>
</template>
