import { computed, ref } from 'vue'
import type { PublicStats } from '../community/ranking'
import { maskedNickname, record, REPORT_YEAR } from '../report/annual'
import { defineStore } from 'pinia'

import type { Report, UsageRecord } from '../report/annual'
export type { Report, UsageRecord, WaterVolume } from '../report/annual'

interface CampusData {
  campus: { school: string | null; syncedAt: string | null; price: number | null }
  records: {
    usedAt: string
    durationMinutes: number
    amount: number
    missingDuration: boolean
    missingAmount: boolean
    location?: string
    device?: string
    liters?: number
  }[]
}
export interface CommunityPost {
  id: string
  nickname: string
  signature?: string | null
  year: number
  avatarKey?: string | null
  mine: boolean
  messages: number
  liked: boolean
  summary: Pick<Report, 'year' | 'totalUsageCount' | 'personality'> & { buddyIndex: number }
  likes: number
  publishedAt?: string
}

const tokenKey = 'waterprint-v2-token'
const profileKey = 'waterprint-v2-profile'
const retryKey = 'waterprint-campus-retry-at'

function readStored<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || '') as T
  } catch {
    return fallback
  }
}

export const useWaterprintStore = defineStore('waterprint', () => {
  const token = ref<string>(localStorage.getItem(tokenKey) || '')
  const profile = ref<{
    id: string
    phone: string
    nickname: string
    signature?: string | null
    avatarKey?: string | null
  }>(readStored(profileKey, { id: '', phone: '', nickname: '' }))
  const rankings = ref<PublicStats[]>([])
  const rankingError = ref(false)
  let rankingRevision = 0
  let rankingSchool: string | null | undefined
  async function loadRankings() {
    const key = ++rankingRevision
    rankingError.value = false
    if (rankingSchool !== campus.value?.school || !token.value) rankings.value = []
    rankingSchool = campus.value?.school
    if (!rankingSchool || !token.value) return
    try {
      const rows = await request<PublicStats[]>('/community/rankings', { cache: 'no-store' })
      if (key === rankingRevision) rankings.value = rows
    } catch {
      if (key === rankingRevision) {
        rankings.value = []
        rankingError.value = true
      }
    }
  }
  const loading = ref(false)
  const importUntil = ref(0)
  const campus = ref<CampusData['campus']>()
  const personal = ref<UsageRecord[]>([])
  const mobile = computed(() => maskedNickname(profile.value.phone))
  const customNickname = computed(() =>
    profile.value.nickname === mobile.value || profile.value.nickname === '水迹同学' ? '' : profile.value.nickname,
  )
  let revision = 0
  const isLoggedIn = computed(() => Boolean(token.value))
  function logout() {
    localStorage.removeItem(tokenKey)
    localStorage.removeItem(profileKey)
    revision++
    loading.value = false
    campus.value = undefined
    personal.value = []
    importUntil.value = 0
    campusRetryAt.value = 0
    sessionStorage.removeItem(retryKey)
    token.value = ''
    profile.value = { id: '', phone: '', nickname: '' }
  }

  async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const session = token.value
    const headers = new Headers(options.headers)
    if (options.body) headers.set('content-type', 'application/json')
    if (token.value) headers.set('authorization', `Bearer ${token.value}`)
    const response = await fetch(`/api${path}`, { ...options, headers }).catch((error) => {
      if (options.signal?.aborted) throw error
      throw new Error('暂时连不上校园服务，请稍后重试。')
    })
    const body = await response.json().catch(() => null)
    if (
      response.status === 401 &&
      session &&
      session === token.value &&
      !path.startsWith('/auth/verify-code')
    )
      logout()
    if (!body || response.status >= 500) throw new Error(body?.message || '暂时连不上校园服务，请稍后重试')
    if (!response.ok) throw new Error(body.message || body.error || `请求失败 ${response.status}`)
    return body as T
  }

  async function requestCode(phone: string, consent: boolean) {
    const result = await request<{ expiresIn: number; cooldown: number }>('/auth/request-code', {
      method: 'POST',
      body: JSON.stringify({ phone, provider: 'qzxy', consent }),
    })
    rememberCooldown(result.cooldown)
    return result
  }
  async function login(
    phone: string,
    credential: { code: string } | { password: string },
    signal: AbortSignal,
    consent: boolean,
  ) {
    const result = await request<{ accessToken: string; importWindow: number; user: typeof profile.value }>(
      'password' in credential ? '/auth/password' : '/auth/verify-code',
      {
        method: 'POST',
        signal,
        body: JSON.stringify({ phone, ...credential, provider: 'qzxy', consent }),
      },
    )
    if (signal.aborted) return
    importUntil.value = Date.now() + result.importWindow * 1000
    token.value = result.accessToken
    profile.value = result.user
    localStorage.setItem(tokenKey, token.value)
    localStorage.setItem(profileKey, JSON.stringify(profile.value))
  }
  function setPersonal(result: CampusData) {
    campus.value = result.campus
    personal.value = result.records.flatMap((r) => {
      const item = record(r.usedAt, r.durationMinutes, r.amount, r.location, undefined, r.liters)
      return item
        ? [{ ...item, device: r.device, missingDuration: r.missingDuration, missingAmount: r.missingAmount }]
        : []
    })
  }
  async function loadSaved(signal?: AbortSignal) {
    if (!token.value) return false
    const current = ++revision
    loading.value = true
    try {
      const result = await request<CampusData & { user: typeof profile.value; importWindow: number }>(
        '/sync/qzxy/saved',
        { signal, cache: 'no-store' },
      )
      if (current !== revision || signal?.aborted) return false
      importUntil.value = Date.now() + result.importWindow * 1000
      profile.value = result.user
      localStorage.setItem(profileKey, JSON.stringify(profile.value))
      setPersonal(result)
      return true
    } finally {
      if (current === revision) loading.value = false
    }
  }
  async function savePrice(price: number | null) {
    const session = token.value
    const result = await request<{ price: number | null }>('/sync/qzxy/price', {
      method: 'PATCH',
      body: JSON.stringify({ price }),
    })
    if (!campus.value || session !== token.value) return false
    campus.value.price = result.price
    return true
  }
  async function saveProfile(nickname: string, signature: string) {
    const session = token.value
    const result = await request<typeof profile.value>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ nickname, signature }),
    })
    if (session !== token.value) return false
    profile.value.nickname = result.nickname
    profile.value.signature = result.signature
    localStorage.setItem(profileKey, JSON.stringify(profile.value))
    return true
  }
  async function createReport(report: Report) {
    return request<{ id: string }>('/reports', {
      method: 'POST',
      body: JSON.stringify({ year: report.year, flow: report.water?.flow }),
    })
  }
  async function getReport(id: string, publicOnly = false) {
    const saved = await request<{ summary: Report; nickname: string; visibility: string }>(`/reports/${id}`)
    if (saved.visibility !== 'PUBLIC' && (publicOnly || saved.visibility !== 'LINK')) throw new Error('报告未公开')
    if (
      saved.summary?.year !== REPORT_YEAR ||
      !saved.summary.peakDay?.date?.startsWith(REPORT_YEAR + '-') ||
      (saved.summary.longest && !saved.summary.longest.date?.startsWith(REPORT_YEAR + '-'))
    )
      throw new Error('仅支持 2026 年的热水报告。')
    if (!saved.summary.monthStats?.length || !saved.summary.personality) throw new Error('报告数据不完整')
    return { ...saved.summary, nickname: saved.nickname || saved.summary.nickname, id }
  }
  async function publishReport(id: string) {
    return request<{ id: string; updated: boolean }>(`/reports/${id}/publish`, { method: 'POST' })
  }
  async function changeAvatar(image?: string) {
    const session = token.value
    const updated = await request<{ avatarKey: string | null }>(
      '/auth/avatar',
      image ? { method: 'PUT', body: JSON.stringify({ image }) } : { method: 'DELETE' },
    )
    if (session !== token.value) return
    profile.value.avatarKey = updated.avatarKey
    localStorage.setItem(profileKey, JSON.stringify(profile.value))
  }
  const campusRetryAt = ref(Number(sessionStorage.getItem(retryKey)) || 0)
  function rememberCooldown(seconds: number) {
    campusRetryAt.value = Date.now() + seconds * 1000
    sessionStorage.setItem(retryKey, String(campusRetryAt.value))
  }
  function importScope(consent: boolean) {
    if (consent !== true) throw new Error('请先阅读并同意《数据授权与隐私保护协议》。')
    return { year: REPORT_YEAR, consent }
  }
  async function requestCampusCode(consent: boolean, signal: AbortSignal) {
    const result = await request<{ cooldown: number }>('/sync/qzxy/code', {
      method: 'POST',
      body: JSON.stringify(importScope(consent)),
      signal,
    })
    if (!signal.aborted) rememberCooldown(result.cooldown)
  }
  async function syncQzxy(
    auth: { smsCode: string } | { password: string } | { useLogin: true },
    consent: boolean,
    signal: AbortSignal,
  ) {
    const current = ++revision
    loading.value = false
    try {
      const result = await request<CampusData & { imported: number; invalid: number; message?: string }>(
        '/sync/qzxy',
        {
          method: 'POST',
          body: JSON.stringify({ ...auth, ...importScope(consent) }),
          signal,
        },
      )
      if (current !== revision || signal.aborted) return
      setPersonal(result)
      return {
        rows: personal.value,
        invalid: result.invalid + result.records.length - personal.value.length,
        message: result.message,
      }
    } finally {
      if (current === revision && 'useLogin' in auth) importUntil.value = 0
    }
  }

  return {
    campus,
    mobile,
    customNickname,
    personal,
    loadSaved,
    token,
    profile,
    request,
    changeAvatar,
    rankings,
    rankingError,
    loadRankings,
    loading,
    isLoggedIn,
    logout,
    requestCode,
    login,
    saveProfile,
    savePrice,
    createReport,
    getReport,
    publishReport,
    campusRetryAt,
    importUntil,
    requestCampusCode,
    syncQzxy,
  }
})
