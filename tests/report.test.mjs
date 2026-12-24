import { test } from 'node:test'
import assert from 'node:assert/strict'
import { waterBuddy, portraits } from '../frontend/src/report/buddy.ts'
import {
  accountNickname,
  fixedWaterPrice,
  maskedNickname,
  buildReport,
  createDemoRecords,
  hasPlaces,
  litersOf,
  record,
  averageYuan,
  hasDuration,
  formatDuration,
  billTime,
  ledgerRows,
  ledgerCsv,
  deviceStats,
  knownCharges,
  receiptTotals,
  referenceVolume,
  waterMemories,
  waterFor,
} from '../frontend/src/report/annual.ts'
import { shareLink, networkScope, reportEntry } from '../frontend/src/sharing/shareUrl.ts'
import { compare, leaders, ownStats } from '../frontend/src/community/ranking.ts'
import { analogy, comparisons, percentage } from '../frontend/src/report/waterScale.ts'

test('云南大学及本校校区使用固定单价，其他学校仍可调整', () => {
  for (const school of ['云南大学', '云南大学（呈贡校区）', ' 云南大学 东陆校区 '])
    assert.equal(fixedWaterPrice(school), true)
  for (const school of [null, '云南大学滇池学院', '云南师范大学'])
    assert.equal(fixedWaterPrice(school), false)
})

test('默认昵称只展示手机号首尾，保留自定义昵称，异常号码不回显', () => {
  assert.equal(maskedNickname('13800001234'), '138****1234')
  assert.equal(accountNickname('水迹同学', '13800001234'), '138****1234')
  assert.equal(accountNickname('晚风', '13800001234'), '晚风')
  assert.equal(maskedNickname('13800001234x'), '校园用户')
})

test('海报二维码只指向站点首页，不包含个人报告编号或查询参数', () => {
  assert.equal(reportEntry('https://report.example/report/abc?demo=1#community'), 'https://report.example/')
  assert.throws(() => reportEntry('javascript:void(0)'))
})

const bill = (date, amount, duration, location = '', device, liters) => ({
  ...record(date, duration ?? 0, amount ?? 0, location, undefined, liters),
  device,
  missingDuration: duration == null,
  missingAmount: amount == null,
})

test('明细按年和月过滤，缺金额不计零，设备按名称与楼栋分组且不进公开摘要', () => {
  const rows = [
    bill('2026-03-02', 0.189, null, '东楼', '淋浴 01'),
    bill('2026-03-01', null, null, '东楼', '淋浴 01'),
    bill('2026-02-01', 0, null, '西楼', '淋浴 01'),
    bill('2026-04-01', null, null, '北楼', '未知设备'),
    bill('2025-01-01', 100, null, '西楼', '旧设备'),
  ]
  assert.equal(ledgerRows(rows, 0).length, 4)
  assert.deepEqual(knownCharges(ledgerRows(rows, 3)), { count: 1, amount: 0.189 })
  assert.deepEqual(knownCharges(ledgerRows(rows, 2)), { count: 1, amount: 0 })
  assert.equal(knownCharges(ledgerRows(rows, 4)).amount, undefined)
  assert.deepEqual(
    deviceStats(rows).map((g) => [g.location, g.rows.length]),
    [
      ['东楼', 2],
      ['西楼', 1],
    ],
  )
  assert.doesNotMatch(JSON.stringify(build(rows)), /淋浴|device|旧设备/)
  assert.equal(hasPlaces(build(rows.slice(0, 2))), false)
})

test('导出仅保留当年数据，空金额仍为空，设备和地点不作为公式执行', () => {
  const rows = [
    bill('2026-01-02', null, null, '@东楼', '=1+1'),
    bill('2025-12-30', 2, null, '西楼', '旧设备'),
  ]
  const output = ledgerCsv(rows)
  assert.doesNotMatch(output, /旧设备|西楼/)
  assert.match(output, /"'=1\+1"/)
  assert.match(output, /"'@东楼"/)
  assert.match(output, /"2026-01-02","","",/)
})
test('分享地址只携带公开报告编号或示例标记，剔除当前页参数', () => {
  const origin = 'https://water.example/preview?unrelated=abc#sync'
  assert.equal(shareLink(origin, 'test_2026-1'), 'https://water.example/report/test_2026-1')
  assert.equal(shareLink(origin), 'https://water.example/?demo=1')
  assert.throws(() => shareLink(origin, ''))
  assert.throws(() => shareLink(origin, 'x?user=abc'))
  assert.throws(() => shareLink('file:///report/'))
  assert.ok(networkScope('http://localhost:5173').includes('本机'))
  assert.ok(networkScope('http://192.168.1.3:5173').includes('局域网'))
  assert.equal(networkScope(origin), '')
})

const build = (rows) => buildReport(rows, 'qzxy', '测试同学')

test('示例和跨年账单仅统计北京时间 2026 年的记录', () => {
  assert.ok(createDemoRecords().every((row) => row.date.startsWith('2026-')))
  const rows = [
    bill('2025-12-31T15:59:59Z', 0, 0, '旧楼', null, 800),
    bill('2025-12-31T16:00:00Z', 0, 0, '宿舍', null, 30),
    bill('2026-12-31T15:59:59Z', 0, 0, '宿舍', null, 50),
    bill('2026-12-31T16:00:00Z', 0, 0, '新楼', null, 600),
  ]
  const r = build(rows)
  assert.equal(r.year, 2026)
  assert.equal(r.totalUsageCount, 2)
  assert.equal(r.monthStats[0].count, 1)
  assert.equal(r.monthStats[11].count, 1)
  assert.equal(r.water.measured, 80)
  assert.equal(hasPlaces(r), false)
  assert.throws(() => build([rows[0], rows[3]]), /2026/)
  assert.throws(() => build([]), /2026/)
})

test('不展示空地点、未知地点和单楼栋，分享摘要也不包含楼名', () => {
  const r = build(['A 栋', '未知', 'A栋'].map((place, i) => bill('2026-01-0' + (i + 1), null, 10, place)))
  assert.equal(hasPlaces(r), false)
  assert.equal(r.longest.location, '')
  assert.equal(r.favoriteLocation, '')
  assert.deepEqual(r.locationStats, [])
  assert.equal(hasPlaces(build(createDemoRecords())), true)
  assert.equal(hasPlaces(build([bill('2026-01-01'), bill('2026-03-03', null, null, '未标注地点')])), false)
})

test('旧版时长报告逐行优先计入升数，仅对缺失升数的时长应用流量', () => {
  const r = buildReport(
    [
      record('2026-01-16', 8, 0.76, '', 20, 57),
      record('2026-03-03', 12, 1.1, '', 7, 86),
      record('2026-05-06', 10, 0.9),
      record('2026-05-06', 6, 0.6, '', 22, 42),
    ],
    'legacy',
    '同学',
  )
  const w = waterFor(r)
  assert.equal(w.measured, 185)
  assert.equal(w.minutes, 10)
  assert.equal(litersOf(w, 8), 265)
  assert.equal(litersOf(w, 10), 285)
  assert.equal(
    w.months.reduce((sum, m) => sum + litersOf(m, 8), 0),
    265,
  )
  assert.equal(r.peakDay.date, '2026-05-06')
})

test('区分零升和缺失升数', () => {
  const r = build(
    [0, 100, 0.5, 2, null].map((v, i) => bill('2026-01-0' + (i + 1), null, i === 4 ? null : 6, '', null, v)),
  )
  assert.equal(litersOf(r.water, 8), 102.5)
  assert.equal(r.water.missing, 1)
  assert.equal(r.amountCount, 0)
  const dateOnly = build([bill('2026-01-02')])
  assert.equal(waterFor(dateOnly), undefined)
  assert.equal(dateOnly.durationCount, 0)
  assert.equal(dateOnly.favoriteTime, '未记录小时')
})

test('日期使用北京时间，拒绝无效日期', () => {
  assert.equal(record('2025-12-31T16:30:00Z', 4, 1).date, '2026-01-01')
  assert.equal(record('2026-02-29', 4, 1), null)
  assert.equal(record('2026-01-01', 4, 1, '', 27), null)
  assert.equal(record('2026-05-01', 0.01, 0, '', undefined, 70).liters, 70)
})

test('日常换算自动选择深度单位，极小比例不舍入为零', () => {
  assert.equal(analogy(265, 0), '1.33 厘米')
  assert.equal(analogy(20_000, 0), '1 米')
  assert.equal(analogy(189, 1), '10 桶')
  assert.equal(analogy(300, 2), '2 次澡')
  assert.equal(percentage(4500, comparisons[0].liters), '1%')
  assert.equal(percentage(24264, comparisons[1].liters), '6.17 × 10⁻⁸%')
  assert.equal(percentage(24264, comparisons[2].liters), '3.42 × 10⁻¹⁵%')
})

test('默认按金额换算，保留实测升数和零元账单，逐月合计与全年一致', () => {
  const rows = [
    record('2026-01-01', 7, 0.189, '', undefined, 10),
    record('2026-02-01', 10, 0.189),
    record('2026-03-01', 0, 0.189),
    record('2026-04-01', 0, 0),
  ]
  const normal = buildReport(rows, 'qzxy', '测试')
  assert.equal(normal.water.priceSource, 'reference')
  assert.equal(normal.water.price, 0.027)
  const r = buildReport(rows, 'qzxy', '测试', 0.027)
  assert.equal(r.water.priceSource, 'custom')
  assert.equal(r.water.priced, normal.water.priced)
  assert.equal(r.totalAmount, 0.567)
  assert.equal(r.water.missing, 0)
  assert.equal(r.water.measured, 10)
  assert.equal(r.water.minutes, 0)
  assert.equal(r.water.priced, 14)
  assert.equal(litersOf(r.water, 8), 24)
  assert.deepEqual(
    r.water.months.slice(0, 4).map((month) => litersOf(month, 8)),
    [10, 7, 7, 0],
  )
  assert.equal(
    r.water.months.reduce((sum, month) => sum + litersOf(month, 8), 0),
    litersOf(r.water, 8),
  )
  assert.equal(r.totalDuration, normal.totalDuration)
  assert.equal(r.totalAmount, normal.totalAmount)
  assert.equal(r.water.months[3].missing, 0)
})

test('纯金额账单按参考价估算，保留千分位，不推断时长或地点', () => {
  const rows = [bill('2026-02-01', 0.189), bill('2026-02-01', 2.565), bill('2026-12-02', 0.27)]
  const r = buildReport(rows, 'qzxy', '私密昵称')
  const b = receiptTotals(r)
  assert.deepEqual(b, { year: 2026, source: 'qzxy', days: 2, months: 2, count: 3, amount: 3.024 })
  assert.equal(averageYuan(b.amount, b.count), '1.01')
  assert.equal(averageYuan(b.amount, b.days), '1.51')
  assert.equal(waterFor(r).priced, 112)
  assert.equal(r.durationCount, 0)
  assert.equal(r.favoriteTime, '未记录小时')
  assert.equal(hasPlaces(r), false)
  assert.deepEqual(
    waterMemories(r, rows).map((x) => x.key),
    ['peak', 'latest'],
  )
  assert.deepEqual(
    waterMemories(r, []).map((x) => x.key),
    ['peak'],
  )
})
test('缺金额不出整年小票，零元仍计入，示例保留来源', () => {
  assert.equal(receiptTotals(build([bill('2026-01-03', 0.5), bill('2026-03-04')])), undefined)
  assert.equal(receiptTotals(build([bill('2026-01-03')])), undefined)
  assert.equal(receiptTotals(build([bill('2026-01-01', 0)])).amount, 0)
  assert.equal(receiptTotals(buildReport(createDemoRecords(), 'demo', '测试')).source, 'demo')
})
test('自填单价只换算缺少升数的账单，清除后恢复参考价，缺金额不按时长补算', () => {
  const rows = [
    bill('2026-01-02', 2, 5, '', undefined, 3),
    bill('2026-01-02', 2, 5),
    bill('2026-02-01', 1),
    bill('2026-02-02', undefined, 2),
    bill('2026-02-03', 0),
  ]
  const report = buildReport(rows, 'qzxy', '测试', 0.02)
  const w = report.water
  assert.equal(w.measured, 3)
  assert.equal(w.priced, 150)
  assert.equal(w.minutes, 0)
  assert.equal(w.missing, 1)
  assert.equal(w.months[0].priced, 100)
  assert.equal(w.months[1].priced, 50)
  assert.equal(litersOf(w, 9), 153)
  const restored = buildReport(rows, 'qzxy', '测试')
  assert.equal(report.totalAmount, restored.totalAmount)
  assert.equal(restored.water.minutes, 0)
  assert.equal(restored.water.price, 0.027)
  assert.equal(restored.water.priced, 111.111)
  assert.equal(restored.water.missing, 1)
})
test('实测零升优先于金额，零元和缺失金额分开处理', () => {
  const measured = bill('2026-04-12', 0.27, 5, '', undefined, 0)
  const free = bill('2026-05-12', 0)
  const unknown = bill('2026-06-12', undefined, 8)
  const w = waterFor(buildReport([measured, free, unknown], 'qzxy', '测试'))
  assert.equal(w.months[3].priced, undefined)
  assert.equal(w.months[3].missing, 0)
  assert.equal(w.months[4].priced, 0)
  assert.equal(w.months[5].missing, 1)
  assert.equal(litersOf(w, w.flow), 0)
  assert.equal(waterFor(buildReport([unknown], 'qzxy', '测试')), undefined)
})

test('逐笔估算舍入到毫升，支持只有汇总金额的旧版预览', () => {
  const rows = [bill('2026-01-02', 2.565), bill('2026-01-03', 0.189)]
  const r = buildReport(rows, 'qzxy', '水迹')
  const b = receiptTotals(r)
  assert.equal(referenceVolume(b, rows).priced, 102)
  assert.equal(referenceVolume(b).priced, 102)
  assert.equal(waterFor(r).priced, 102)
  assert.equal(r.water.price, 0.027)
  const small = [bill('2026-01-02', 0.012), bill('2026-01-03', 0.012)]
  const s = receiptTotals(buildReport(small, 'qzxy', '水迹'))
  for (const source of ['demo', 'qzxy']) {
    const report = buildReport(small, source, '水迹')
    assert.equal(report.water.priced, 0.888)
    assert.equal(report.water.months[0].priced, 0.888)
  }
  assert.equal(referenceVolume(s, small).priced, 0.888)
  assert.equal(referenceVolume(s).priced, 0.889)
})

test('账单按北京时间分月和降序展示，不补造缺失的时间，个人明细不进入公开摘要', () => {
  const rows = [
    bill('2025-03-10', 8),
    bill('2026-03-10', 1.005),
    bill('2026-03-10 19:02', 0.19),
    bill('2026-03-10 19:35', 0.03),
    bill('2026-03-31T16:10:22Z', 0.5),
  ]
  assert.deepEqual(ledgerRows(rows, 3).map(billTime), ['19:35', '19:02', ''])
  assert.equal(ledgerRows(rows, 0).length, 4)
  assert.equal(billTime(ledgerRows(rows, 4)[0]), '00:10')
  assert.equal(billTime(bill('2026-04-05 06:18', 0.03)), '06:18')
  assert.equal(averageYuan(1.005, 1), '1.01')
  const summary = buildReport(rows, 'qzxy', 'user')
  assert.equal(summary.longest, undefined)
  assert.ok(!JSON.stringify(summary).includes('19:35'))
})

test('时长部分缺失时单独统计有效笔数和最长一次', () => {
  const r = build([
    bill('2026-01-04', null, 4.5),
    bill('2026-02-01', null, 12),
    bill('2026-03-12', null, 4.5),
    bill('2026-04-03'),
  ])
  assert.equal(r.totalDuration, 21)
  assert.equal(r.durationCount, 3)
  assert.equal(r.longest.date, '2026-02-01')
  assert.equal(hasDuration(r), true)
  assert.equal(hasDuration(build([bill('2026-11-10', 1.234)])), false)
  assert.equal(formatDuration(61.5), '1 小时 1 分钟 30 秒')
  assert.equal(ownStats(r).duration, null)
})
test('社区同分并列，分母排除本人和缺失项，示例、公开链接或空社区不显示比较', () => {
  const r = build([bill('2026-01-04', 3, 6)])
  const p = { ...ownStats(r), mine: false }
  const rows = [
    { ...p, amount: 7 },
    p,
    { ...p, amount: null },
    { ...p, amount: 2 },
    { ...p, amount: 3 },
    { ...p, amount: 1, mine: true },
  ]
  assert.deepEqual(
    leaders(rows, 'amount').map((x) => x.place),
    [1, 2, 2, 4, 5],
  )
  assert.deepEqual(compare(rows, r, 'amount'), { percent: 25, participants: 4 })
  assert.equal(compare(rows, { ...r, source: 'demo' }, 'amount'), undefined)
  assert.equal(compare(rows, { ...r, id: 'share' }, 'amount'), undefined)
  assert.equal(compare([], r, 'amount'), undefined)
  assert.equal(leaders([p], 'volume')[0].value, 111.11)
  assert.equal(leaders([{ ...p, water: null }], 'volume').length, 0)
})

test('示例始终使用虚构昵称，八种水滴按时段、时长、地点和覆盖月份分类', () => {
  const demo = buildReport(createDemoRecords(), 'demo', '13800000000')
  assert.equal(demo.nickname, '水滴同学')
  assert.doesNotMatch(JSON.stringify(demo), /13800000000/)
  const at = (hour, duration) =>
    Array.from({ length: 4 }, (_, i) => bill('2026-01-0' + (i + 1) + ' ' + hour + ':00', 1, duration))
  const cases = [
    at('23'),
    at('07'),
    at('15'),
    at('15', 3).map((x) => ({ ...x, hour: undefined })),
    createDemoRecords(),
    Array.from({ length: 6 }, (_, i) => bill('2026-05-21', 2, 9, '楼' + (i % 3))),
    Array.from({ length: 12 }, (_, i) => bill('2026-' + String(i + 1).padStart(2, '0') + '-01', 1)),
    [bill('2026-01-01', 1)],
  ]
  assert.deepEqual(
    cases.map((rows) => waterBuddy(build(rows)).index),
    [0, 1, 2, 3, 4, 5, 6, 7],
  )
  assert.equal(new Set(portraits).size, 8)
})
