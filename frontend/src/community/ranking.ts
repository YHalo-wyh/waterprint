import type { Report } from '../stores/waterprint'

export interface PublicStats {
  id: string
  avatarKey?: string | null
  signature?: string | null
  nickname: string
  mine: boolean
  likes: number
  liked: boolean
  amount: number | null
  duration: number | null
  longest: number | null
  count: number
  days: number
  peak: number | null
  busiestHour: number | null
  busiestMonth: number | null
  placeVisits: number | null
  water: { measured: number; minutes: number; flow: number; priced?: number } | null
}
export type Metric =
  | 'count'
  | 'amount'
  | 'duration'
  | 'volume'
  | 'longest'
  | 'days'
  | 'peak'
  | 'perBill'
  | 'perDay'
  | 'busiestHour'
  | 'busiestMonth'
  | 'placeVisits'
export const labels: Record<Metric, string> = {
  count: '次数',
  amount: '总花费',
  duration: '总时长',
  volume: '总水量',
  longest: '单次最长',
  days: '天数',
  peak: '单日次数',
  perBill: '每笔均价',
  perDay: '日均花费',
  busiestHour: '高峰时段次数',
  busiestMonth: '单月最高次数',
  placeVisits: '常去地点次数',
}
export function ownStats(r: Report): PublicStats {
  const complete = r.durationCount === r.totalUsageCount
  const highest = (items?: { count: number }[]) =>
    items?.length && items.reduce((sum, v) => sum + v.count, 0) === r.totalUsageCount
      ? Math.max(...items.map((v) => v.count))
      : null
  return {
    id: r.id ?? '',
    nickname: r.nickname,
    mine: true,
    likes: 0,
    liked: false,
    amount: r.amountCount === r.totalUsageCount ? r.totalAmount : null,
    duration: complete ? r.totalDuration : null,
    longest: complete ? (r.longest?.duration ?? null) : null,
    busiestHour: highest(r.hourStats),
    busiestMonth: highest(r.monthStats),
    placeVisits: highest(r.locationStats),
    count: r.totalUsageCount,
    days: r.activeDays,
    peak: r.peakDay.count,
    water: r.water?.missing === 0 ? r.water : null,
  }
}

export function score(row: PublicStats, by: Metric) {
  if (by === 'volume') {
    const w = row.water
    if (!w) return null
    return Math.round((w.measured + w.minutes * w.flow + (w.priced ?? 0)) * 100) / 100
  }
  if (by === 'perBill' || by === 'perDay') {
    const n = by === 'perBill' ? row.count : row.days
    return row.amount != null && n > 0 ? Math.round(Math.round(row.amount * 1000) / (n * 10)) / 100 : null
  }
  return row[by]
}

export function leaders(rows: PublicStats[], by: Metric) {
  const sorted = rows
    .flatMap((row) => {
      const value = score(row, by)
      return value != null && value >= 0 && Number.isFinite(value) ? [{ ...row, value }] : []
    })
    .sort((a, b) => b.value - a.value)
  let place = 0
  return sorted.map((row, i) => {
    if (!i || row.value !== sorted[i - 1].value) place = i + 1
    return { ...row, place }
  })
}

export function compare(rows: PublicStats[], report: Report, by: Metric) {
  if (report.source === 'demo' || report.id) return
  const value = score(ownStats(report), by)
  if (value == null) return
  const pool = rows
    .filter((row) => !row.mine)
    .map((row) => score(row, by))
    .filter((v): v is number => v != null && Number.isFinite(v) && v >= 0)
  if (!pool.length) return
  const lower = pool.filter((n) => n < value).length
  return { percent: Math.floor((1000 * lower) / pool.length) / 10, participants: pool.length }
}
