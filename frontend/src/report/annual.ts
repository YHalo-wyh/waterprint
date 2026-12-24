import {
  REPORT_YEAR,
  reportRecords,
  defaultFlow,
  referencePrice,
  referenceMilliliters,
  two,
  validLocation,
  type Report,
  type UsageRecord,
  type WaterVolume,
} from '../../../backend/src/reports/annual'
export * from '../../../backend/src/reports/annual'
export const reportTitle = `${REPORT_YEAR}年趣智校园热水年度报告`
export const litersOf = (water: Pick<WaterVolume, 'measured' | 'minutes' | 'priced'>, flow: number) =>
  water.measured + water.minutes * flow + (water.priced ?? 0)
export const formatYuan = (amount: number) => amount.toFixed(3).replace(/0$/, '')
export const formatLiters = (liters: number) =>
  liters > 0 && liters < 0.01 ? '< 0.01' : liters.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
// Export only aggregate values. A partial bill cannot supply a daily price.
export function receiptTotals(r: Report) {
  if (
    !r.activeDays ||
    !r.totalUsageCount ||
    r.amountCount !== r.totalUsageCount ||
    !Number.isFinite(r.totalAmount)
  )
    return
  return {
    year: r.year,
    source: r.source,
    amount: r.totalAmount,
    count: r.totalUsageCount,
    days: r.activeDays,
    months: r.monthStats.filter((m) => m.count > 0).length,
  }
}
export type Receipt = NonNullable<ReturnType<typeof receiptTotals>>
export function averageYuan(total: number, count: number) {
  const value = total / count
  if (value > 0 && value < 0.01) return '< 0.01'
  return (Math.round(Math.round(total * 1000) / (10 * count)) / 100).toFixed(2)
}
// Older shared reports may have a total but no individual bills.
export function referenceVolume(bill: Receipt, rows: UsageRecord[] = []): WaterVolume {
  const ml =
    rows.length === bill.count
      ? rows.reduce((sum, r) => sum + referenceMilliliters(r.amount), 0)
      : referenceMilliliters(bill.amount)
  return {
    measured: 0,
    minutes: 0,
    missing: 0,
    months: [],
    flow: 0,
    price: referencePrice,
    priceSource: 'reference',
    priced: ml / 1000,
  }
}
export function deviceLabel(value?: string) {
  const name = value?.trim().replace(/\s+/g, ' ')
  if (
    !name ||
    !validLocation(name) ||
    /^(未知设备|暂无设备|设备|未命名|\d{7,}|(?:[a-f\d]{2}[:-]?){6})$/i.test(name)
  )
    return
  return name
}
export function deviceStats(rows: UsageRecord[]) {
  const groups = new Map<string, { name: string; location: string; rows: UsageRecord[] }>()
  for (const row of reportRecords(rows)) {
    const name = deviceLabel(row.device)
    if (!name) continue
    const location = validLocation(row.location) ? row.location.trim() : ''
    const key = JSON.stringify([name, location])
    const group = groups.get(key) ?? { name, location, rows: [] as UsageRecord[] }
    group.rows.push(row)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.rows.length - a.rows.length)
}
export function knownCharges(rows: UsageRecord[]) {
  const known = rows.filter((row) => !row.missingAmount)
  return {
    count: known.length,
    amount: known.length
      ? known.reduce((sum, row) => sum + Math.round(row.amount * 1000), 0) / 1000
      : undefined,
  }
}
export function waterFor(report: Report): WaterVolume | undefined {
  if (report.water) return report.water.missing < report.totalUsageCount ? report.water : undefined
  // Older public summaries only have total minutes.
  if (report.totalDuration > 0)
    return { measured: 0, minutes: report.totalDuration, missing: 0, flow: defaultFlow, months: [] }
}
export function createDemoRecords(): UsageRecord[] {
  const locations = ['北区宿舍 3 号楼', '南区宿舍 8 号楼', '图书馆生活区']
  const showers = [
    ['星河 01 号花洒', '星河 02 号花洒'],
    ['云海 03 号花洒', '云海 02 号花洒'],
    ['青溪 06 号花洒'],
  ]
  // Deterministic sample days; no random changes when switching back to the demo.
  let state = REPORT_YEAR
  return Array.from({ length: 126 }, (_, index) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    const month = (index % 12) + 1
    const days = new Date(Date.UTC(REPORT_YEAR, month, 0)).getUTCDate()
    const date =
      index < 4
        ? `${REPORT_YEAR}-11-20`
        : `${REPORT_YEAR}-${two(month)}-${two(1 + Math.floor((state / 2 ** 32) * days))}`
    const site = state % 11 < 7 ? 0 : state % 11 < 10 ? 1 : 2
    const duration = index === 41 ? 42 : 15 + ((index * 9) % 27)
    return {
      date,
      duration,
      amount: Number((duration * 0.082).toFixed(2)),
      location: locations[site],
      device: showers[site][(state % 7 < 5 ? 0 : 1) % showers[site].length],
      minute: state % 60,
      hour: [7, 18, 22, 23][index % 4],
    }
  })
}

export function formatDuration(minutes: number) {
  const seconds = Math.round(minutes * 60)
  if (minutes > 0 && !seconds) return '不到 1 秒'
  const h = Math.floor(seconds / 3600),
    m = Math.floor((seconds % 3600) / 60),
    s = seconds % 60
  return [h && h + ' 小时', m && m + ' 分钟', s && s + ' 秒'].filter(Boolean).join(' ') || '0 秒'
}
export function hasDuration(r: Report) {
  return !!r.longest?.duration && r.durationCount !== 0
}
export function billTime(row: UsageRecord) {
  if (row.hour == null) return ''
  return two(row.hour) + (row.minute == null ? ' 点' : ':' + two(row.minute))
}
export function ledgerCsv(rows: UsageRecord[]) {
  const header = ['日期', '时间', '金额', '时长（分钟）', '用水量（升）', '楼栋', '设备名称']
  const cell = (value: unknown) => {
    const text = String(value ?? '').replace(/[\r\n]/g, ' ')
    const safe = /^\s*[=+@\-＝＋＠－]/u.test(text) ? "'" + text : text
    return '"' + safe.replace(/"/g, '""') + '"'
  }
  return (
    '\uFEFF' +
    [
      header,
      ...reportRecords(rows).map((r) => [
        r.date,
        r.hour == null ? '' : r.minute == null ? r.hour : billTime(r),
        r.missingAmount ? '' : formatYuan(r.amount),
        r.missingDuration ? '' : r.duration,
        r.liters,
        r.location,
        deviceLabel(r.device),
      ]),
    ]
      .map((row) => row.map(cell).join(','))
      .join('\r\n')
  )
}
export function ledgerRows(records: UsageRecord[], month: number) {
  return reportRecords(records)
    .filter((row) => !month || Number(row.date.slice(5, 7)) === month)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.hour ?? -1) - (a.hour ?? -1) ||
        (b.minute ?? -1) - (a.minute ?? -1),
    )
}
// First and latest dates only appear in the owner's local view.
export function waterMemories(report: Report, rows: UsageRecord[]) {
  const items = [{ key: 'peak', label: '次数最多', ...report.peakDay }]
  if (report.longest?.duration) items.push({ key: 'longest', label: '用时最长', count: 1, ...report.longest })
  const dates = [...new Set(rows.map((r) => r.date))].sort()
  for (const key of ['first', 'latest']) {
    const date = key === 'first' ? dates[0] : dates[dates.length - 1]
    if (!date || date === report.peakDay.date || (key === 'latest' && date === dates[0])) continue
    const daily = rows.filter((r) => r.date === date)
    items.push({
      key,
      label: key === 'first' ? '初见' : '最近',
      date,
      count: daily.length,
      duration: daily.reduce((s, r) => s + r.duration, 0),
      amount: daily.reduce((s, r) => s + r.amount, 0),
    })
  }
  return items
}
