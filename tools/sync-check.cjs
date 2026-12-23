const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const { once } = require('node:events')
const { resolve } = require('node:path')
require('ts-node').register({ project: resolve(__dirname, '../backend/tsconfig.json'), transpileOnly: true })
const { CampusSmsService } = require('../backend/src/auth/campus-sms.service.ts')
const { SyncService } = require('../backend/src/sync/sync.service.ts')
const { billMonths, billPath } = require('../backend/src/sync/qzxy-client.ts')
const { normalizeHistory } = require('../backend/src/sync/qzxy.ts')

process.env.QZXY_SMS_SUFFIX = 'test-only'
const user = { sub: 'test-only', phone: '13800000000' }
const config = {
  projectId: 11,
  userId: 22,
  accountId: 33,
  telephone: user.phone,
  loginCode: 'demo-config',
  snCode: 'ignored-device',
  macAddress: 'ignored-mac',
}
const empty = { success: true, errorCode: 0, data: null }
const order = (id, date, extra = {}) => ({
  consumeBillDTO: { orderId: id, consumeDate: date, consumeMoney: '0.189', ...extra },
})
test('嵌套楼栋、设备只提取账单名称，不用标识符推断', () => {
  const { records } = normalizeHistory(
    [
      order(1, '2026-02-04', { deviceDTO: { deviceName: '东侧花洒', buildingName: '荷花楼' } }),
      order(2, '2026-02-05', { building: { name: '北苑' }, device: { name: '二号' } }),
      order(3, '2026-02-06', { deviceId: 101, snCode: 'private', device: { mac: 'private' } }),
    ],
    2026,
  )
  assert.deepEqual(
    records.map((r) => [r.location, r.device]),
    [
      ['荷花楼', '东侧花洒'],
      ['北苑', '二号'],
      ['', ''],
    ],
  )
})

const result = (data) => ({ result: { success: true, errorCode: 0, data } })

async function upstream(t, responder) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-23T00:00:00Z') })
  const requests = []
  const profiles = []
  const api = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    let body = ''
    for await (const chunk of req) body += chunk
    const entry = {
      method: req.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      auth: req.headers.authorization,
      form: Object.fromEntries(new URLSearchParams(body)),
    }
    if (['/account/info', '/project/info/triple'].includes(url.pathname))
      profiles.push({ ...entry, project: req.headers['config-project'], keys: req.headers['config-keys'] })
    else requests.push(entry)
    const { status = 200, result } = responder(entry)
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(typeof result === 'string' ? result : JSON.stringify(result))
  })
  api.listen(0, '127.0.0.1')
  await once(api, 'listening')
  const original = {
    base: process.env.QZXY_API_BASE,
    path: process.env.QZXY_HISTORY_PATH,
    env: process.env.NODE_ENV,
  }
  process.env.NODE_ENV = 'test'
  process.env.QZXY_API_BASE = 'http://127.0.0.1:' + api.address().port
  delete process.env.QZXY_HISTORY_PATH
  t.after(() => {
    api.close()
    for (const [k, v] of Object.entries({
      QZXY_API_BASE: original.base,
      QZXY_HISTORY_PATH: original.path,
      NODE_ENV: original.env,
    })) {
      if (v == null) delete process.env[k]
      else process.env[k] = v
    }
  })
  const stored = []
  const campus = new CampusSmsService()
  const owner = {
    id: user.sub,
    phone: user.phone,
    nickname: '公开昵称',
    campusSchool: null,
    campusSyncedAt: null,
    campusPrice: null,
  }
  const service = new SyncService(
    {
      $transaction(fn) {
        return fn(this)
      },
      async $executeRaw() {
        // These fixtures have no unscoped orders. The PostgreSQL check exercises legacy rows.
        assert.ok(stored.every((row) => row.raw.projectId != null))
        return 0
      },
      user: {
        update: async ({ where, data }) => {
          assert.deepEqual(where, { id: user.sub, phone: user.phone })
          assert.ok(!('campusName' in data) && !('nickname' in data))
          Object.assign(owner, Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)))
          return { id: owner.id }
        },
        findUnique: async ({ where, select }) => {
          if (where.id !== owner.id || where.phone !== owner.phone) return null
          if (!select.usageRecords) return { ...owner }
          const {
            source,
            usedAt: { gte, lt },
          } = select.usageRecords.where
          assert.equal(source, 'qzxy')
          assert.equal(gte.toISOString(), '2025-12-31T16:00:00.000Z')
          assert.equal(lt.toISOString(), '2026-12-31T16:00:00.000Z')
          return {
            ...owner,
            usageRecords: stored.filter(
              (r) => r.userId === owner.id && r.source === source && r.usedAt >= gte && r.usedAt < lt,
            ),
          }
        },
      },
      usageRecord: {
        createMany: async ({ data, skipDuplicates }) => {
          assert.equal(skipDuplicates, true)
          const fresh = data.filter(
            (item) => !stored.some((r) => r.userId === item.userId && r.externalId === item.externalId),
          )
          stored.push(...fresh)
          return { count: fresh.length }
        },
      },
    },
    campus,
  )
  return {
    campus,
    service,
    async sync(params = { useLogin: true }) {
      if (params.useLogin) campus.allowImport('fixture', config)
      return service.sync({ ...user, jti: 'fixture' }, { year: 2026, consent: true, ...params })
    },
    profiles,
    stored,
    requests,
  }
}

test('只查 2026 年，按北京时间查询到当月，跨年后最多查 12 个月', () => {
  const now = new Date('2026-02-28T16:00:00Z')
  assert.deepEqual(billMonths(2026, now), ['2026-01', '2026-02', '2026-03'])
  assert.equal(billMonths(2026, new Date('2027-03-01')).length, 12)
  assert.throws(() => billMonths(2026, new Date('2025-12-31T15:59:59Z')), /2026/)
  for (const year of [2025, 2027]) assert.throws(() => billMonths(year, now), /2026/)
})

test('缺少同意、伪布尔值和其他年份在短信、配置和直接导入之前被拒绝', async (t) => {
  const { service, sync, stored, requests } = await upstream(t, () => ({ result: empty }))
  const records = [order(1, '2025-04-10'), order(2, '2026-07-01'), order(3, '2027-01-01')]
  for (const invalid of [
    { consent: undefined },
    { consent: false },
    { consent: 'true' },
    { year: 2025 },
    { year: 2027 },
  ]) {
    await assert.rejects(service.requestSms(user, { year: 2026, consent: true, ...invalid }), /同意|2026/)
    for (const input of [{ config }, { records }, { smsCode: '123456' }]) {
      await assert.rejects(sync({ ...input, ...invalid }), /同意|2026/)
    }
  }
  assert.deepEqual([stored.length, requests.length], [0, 0])
  await assert.rejects(sync({ records }), /方式/)
  await assert.rejects(sync({ config, useLogin: true }), /方式/)
  assert.deepEqual([stored.length, requests.length], [0, 0])
})

test('创建报告时同时核对报告年份和摘要年份', async () => {
  const { ReportsService } = require('../backend/src/reports/reports.service.ts')
  const reports = new ReportsService({})
  for (const key of ['peakDay', 'longest']) {
    const summary = { year: 2026, [key]: { date: '2025-01-01' } }
    await assert.rejects(reports.create('fixture', { year: 2026, summary }), /2026/)
  }
  for (const [year, summaryYear] of [
    [2025, 2026],
    [2026, 2025],
    [2026, 2027],
    [2026, undefined],
  ]) {
    await assert.rejects(reports.create('fixture', { year, summary: { year: summaryYear } }), /2026/)
  }
})

test('登录授权用于 GET 月账单，跳过设备字段，解析 consumeBillDTO，按元和升计量', async (t) => {
  const a = order('first', '2026-01-02 10:45:38', { consumeWaterStr: '7000mL', buildingName: 'A楼' })
  const b = order('second', '20260214173500', { consumeMoney: '2.565' })
  b.waterConsumptionStr = '0.095m³'
  const { sync, requests, stored } = await upstream(t, ({ query }) => {
    if (query.month === '2026-01') return result([a, a])
    if (query.month === '2026-02') return result({ list: [b] })
    if (query.month === '2026-03')
      return result({
        records: [order('third', '2026/03/01 10:45:00', { water: '0升', consumeMoney: '-1' })],
      })
    return { result: empty }
  })
  process.env.QZXY_HISTORY_PATH = '/order/consumeOrder/result/query'
  const data = await sync()
  assert.equal(requests.length, 12)
  assert.equal(new Set(requests.map((req) => req.query.month)).size, 12)
  assert.equal(billPath, '/order/query/account/bill/list')
  assert.deepEqual(requests[0], {
    method: 'GET',
    path: billPath,
    auth: undefined,
    form: {},
    query: {
      projectId: '11',
      userId: '22',
      accountId: '33',
      telephone: user.phone,
      telPhone: user.phone,
      loginCode: 'demo-config',
      phoneSystem: 'android',
      version: '1.1.11',
      billRequestType: '2',
      month: '2026-01',
    },
  })
  assert.equal(data.imported, 3)
  assert.equal(data.duplicates, 1)
  assert.deepEqual(
    data.records.map((r) => r.liters),
    [7, 95, 0],
  )
  assert.equal(data.records[0].amount, 0.189)
  assert.equal(data.records[0].missingDuration, true)
  assert.equal(data.records[1].amount, 2.565)
  assert.equal(data.records[1].usedAt, '2026-02-14T09:35:00.000Z')
  assert.ok(data.records[2].missingAmount)
  assert.doesNotMatch(
    JSON.stringify([data, stored]),
    /demo-config|ignored-device|ignored-mac|13800000000|loginCode/,
  )
  assert.equal(stored.length, 3)
})

test('真实接口未授权返回码 8、HTTP 401/403 首月终止，不保存、不退出水迹', async (t) => {
  const cases = [
    { result: { success: false, errorCode: 8, errorMessage: '未获取到用户信息，请重新登录', data: null } },
    { status: 401 },
    { status: 403 },
  ]
  const { sync, stored, requests } = await upstream(t, () => cases.shift())
  for (let i = 0; i < 3; i++) {
    await assert.rejects(sync(), (e) => e.getStatus() === 422 && e.message.includes('授权'))
  }
  assert.equal(requests.length, 3)
  assert.equal(stored.length, 0)
})

test('无有效配置不外发，明确空月与接口异常有不同结果', async (t) => {
  const cases = [
    { result: { success: false, errorCode: 17, errorMessage: 'private details', data: [] } },
    { result: '<html></html>' },
    result({ value: 1 }),
    { result: { success: true } },
  ]
  const { sync, stored, requests } = await upstream(t, () => cases.shift() || { result: empty })
  await assert.rejects(sync({ config: {} }), /方式/)
  await assert.rejects(sync({ config: { ...config, accountId: 0 } }), /方式/)
  await assert.rejects(sync({ accessToken: 'expired' }), /方式/)
  assert.equal(requests.length, 0)
  await assert.rejects(
    sync(),
    (e) => e.message.includes('错误码 17') && !e.message.includes('private details'),
  )
  await assert.rejects(sync(), /未返回 JSON/)
  await assert.rejects(sync(), /无法识别/)
  await assert.rejects(sync(), /无法识别/)
  assert.match((await sync()).message, /没有消费记录/)
  assert.equal(stored.length, 0)
})

test('中途有月份失败就不保存全年；重复分页和缺失页码时终止', async (t) => {
  let mode = 'failure'
  const { sync, stored } = await upstream(t, ({ query }) => {
    const rows = [order(11, '2026-01-02 12:05')]
    if (mode === 'failure') return query.month === '2026-03' ? { status: 503 } : result(rows)
    return result({ total: 3, current: mode === 'repeat' ? 1 : undefined, records: rows })
  })
  await assert.rejects(sync(), /503/)
  mode = 'repeat'
  await assert.rejects(sync(), /分页不完整/)
  mode = 'unknown'
  await assert.rejects(sync(), /分页不完整/)
  assert.equal(stored.length, 0)
})

test('支持月内分页、北京时间跨年、日期和毫秒时长，区分零值和缺失', async (t) => {
  const a = {
    orderId: 1,
    usageStartedAtMillis: Date.parse('2025-12-31T16:30:00Z'),
    usageDurationMillis: 120000,
    buildingName: 'A楼',
    consumeMoneyStr: '￥1.23',
  }
  const b = { id: 2, consumeDate: '2026-01-14', waterLiters: 0 }
  const c = { id: 3, usedAt: '2026-01-31 23:33:00', durationMinutes: 2, liters: 10 }
  const outside = { id: 4, usedAt: '2026-12-31T16:00:00Z' }
  const { sync, requests } = await upstream(t, ({ query }) => {
    if (query.month !== '2026-01') return result([])
    const current = Number(query.current || 1)
    return result({
      current,
      size: 3,
      total: 6,
      pages: 2,
      records: current === 1 ? [a, b, outside] : [a, c, { date: 'bad' }],
    })
  })
  const data = await sync()
  assert.equal(requests.length, 13)
  assert.equal(requests[1].query.current, '2')
  assert.equal(requests[1].query.month, '2026-01')
  assert.deepEqual([data.imported, data.duplicates, data.otherYears, data.invalid], [3, 1, 1, 1])
  assert.equal(data.records[0].durationMinutes, 2)
  assert.equal(data.records[0].amount, 1.23)
  assert.equal(data.records[1].usedAt, '2026-01-14')
  assert.equal(data.records[1].liters, 0)
  assert.equal(data.records[1].missingDuration, true)
  assert.equal(data.records[1].missingAmount, true)
  assert.equal(data.records[2].usedAt, '2026-01-31T15:33:00.000Z')
  assert.throws(() => normalizeHistory([{ consumeDate: '2025-02-29' }]), /日期/)
})

test('本地模拟短信登录，验证码只可提交一次，手机号由水迹账户确定', async (t) => {
  const { service, sync, requests } = await upstream(t, ({ path }) => {
    if (path === '/user/verification/code/get') return { result: empty }
    if (path === '/user/registerAndLogin')
      return result({
        userId: 22,
        loginCode: 'mock-login-only',
        telephone: user.phone,
        userAccount: { projectId: 11, accountId: 33 },
      })
    return result([])
  })
  const auth = { smsCode: '123456' }
  await assert.rejects(sync(auth), /获取/)
  assert.equal(requests.length, 0)
  await service.requestSms(user, { year: 2026, consent: true })
  await assert.rejects(service.requestSms(user, { year: 2026, consent: true }), (e) => e.getStatus() === 429)
  await sync(auth)
  assert.equal(requests[0].query.telephone, user.phone)
  assert.equal(requests[1].method, 'POST')
  assert.equal(requests[1].form.smsCode, auth.smsCode)
  assert.equal(requests[2].query.loginCode, 'mock-login-only')
  assert.equal(requests[2].query.version, '6.5.24')
  assert.ok(!requests[2].query.smsCode)
  await assert.rejects(sync(auth), /获取/)
})

test('真实短信通道必须通过上游校验，只能在本次登录下经同意同步一次', async (t) => {
  const { AuthService } = require('../backend/src/auth/auth.service.ts')
  const { campus, service, requests } = await upstream(t, ({ path, form }) => {
    if (path === '/user/verification/code/get') return { result: empty }
    if (path === '/user/registerAndLogin') {
      if (form.smsCode !== '012345') return { result: { success: false, errorCode: 33 } }
      return result({
        userId: 22,
        telephone: user.phone,
        loginCode: 'test-upstream-only',
        userAccount: { projectId: 11, accountId: 33 },
      })
    }
    return result([])
  })
  let created = 0
  let identity
  const auth = new AuthService(
    {
      user: {
        upsert: async () => {
          created++
          return { id: user.sub, phone: user.phone, nickname: '测试' }
        },
      },
    },
    {
      signAsync: async (payload) => {
        identity = payload
        return 'test-app-only'
      },
    },
    campus,
  )
  const sent = await auth.requestCode(user.phone)
  assert.deepEqual(sent, { cooldown: 60, expiresIn: 300 })
  const scope = { year: 2026, consent: true, useLogin: true }
  await assert.rejects(service.requestSms(user, scope), (e) => e.getStatus() === 429)
  await assert.rejects(auth.verifyCode(user.phone, '123456'), /验证码/)
  assert.equal(created, 0)
  const login = await auth.verifyCode(user.phone, '012345')
  assert.equal(created, 1)
  assert.doesNotMatch(JSON.stringify([login, identity]), /test-upstream-only|012345|loginCode/)
  await assert.rejects(auth.verifyCode(user.phone, '012345'), /获取/)
  await assert.rejects(service.sync(identity, { ...scope, consent: false }), /同意/)
  await assert.rejects(service.sync({ ...identity, jti: 'unrelated' }, scope), /授权/)
  assert.equal(requests.length, 3)
  assert.equal((await service.saved(identity)).importWindow, 300)
  assert.equal((await service.saved({ ...identity, jti: 'another' })).importWindow, 0)
  assert.equal(requests.length, 3)
  assert.equal((await service.sync(identity, scope)).months, 12)
  assert.equal((await service.saved(identity)).importWindow, 0)
  await assert.rejects(service.sync(identity, scope), /授权/)
  assert.equal(requests.filter((r) => r.path === billPath).length, 12)
  assert.equal(requests.filter((r) => r.path === '/user/verification/code/get').length, 1)
})
test('五分钟后登录授权过期，不会再请求账单', async (t) => {
  const { campus, requests, service } = await upstream(t, () => ({ result: empty }))
  campus.allowImport('test', config)
  t.mock.timers.tick(300001)
  await assert.rejects(
    service.sync({ ...user, jti: 'test' }, { year: 2026, consent: true, useLogin: true }),
    /授权/,
  )
  assert.equal(requests.length, 0)
})

test('只查学校和 2026 年账单，不查姓名，不覆盖自选昵称', async (t) => {
  const { service, stored, profiles, requests, sync } = await upstream(t, ({ path, query }) => {
    if (path === '/project/info/triple') return result({ projectName: '测试学校' })
    return result(
      query.month === '2026-01'
        ? [
            order('private-id', '2026-01-01', { water: 0, deviceName: '花洒 A', deviceId: 'private-device' }),
            order(2, '2026-01-02 00:30:00'),
          ]
        : [],
    )
  })
  await assert.rejects(sync({ config: { ...config, telephone: '13800000001' } }), /方式/)
  await assert.rejects(sync({ config, consent: false }), /同意/)
  assert.equal(requests.length + profiles.length, 0)
  const first = await sync({ useLogin: true, price: 0.027 })
  assert.ok(!('name' in first.campus))
  assert.equal(first.campus.school, '测试学校')
  assert.equal(first.campus.price, 0.027)
  assert.ok(first.campus.syncedAt)
  assert.deepEqual(
    profiles.map((p) => p.path),
    ['/project/info/triple'],
  )
  for (const p of profiles) {
    assert.equal(p.project, '11')
    assert.ok(p.keys.includes('module_list'))
    assert.equal(p.query.version, '6.5.28')
    assert.equal(p.query.telephone, user.phone)
    assert.equal(p.query.telPhone, user.phone)
  }
  stored.push(
    { ...stored[0], userId: 'another' },
    { ...stored[0], source: 'csv' },
    { ...stored[0], usedAt: new Date('2026-12-31T16:00:00Z') },
    { ...stored[0], usedAt: new Date('2025-12-31T15:59:59Z') },
  )
  const saved = await service.saved(user)
  assert.equal(saved.user.nickname, '公开昵称')
  assert.deepEqual(saved.campus, first.campus)
  assert.deepEqual(saved.records, first.records)
  assert.equal(saved.records.length, 2)
  assert.equal(saved.records[0].usedAt, '2026-01-01')
  assert.equal(saved.records[0].liters, 0)
  assert.equal(saved.records[0].device, '花洒 A')
  assert.equal(saved.records[1].liters, undefined)
  assert.equal(saved.records[1].usedAt, '2026-01-01T16:30:00.000Z')
  assert.doesNotMatch(JSON.stringify(saved), /private-|demo-config|loginCode|externalId/)
  await assert.rejects(service.saved({ ...user, sub: 'another' }), /登录/)
  assert.equal(requests.length + profiles.length, 13)
  assert.equal((await sync()).imported, 0)
  assert.equal((await service.saved(user)).user.nickname, '公开昵称')
})

test('学校接口异常时仍可用手机号识别账户、保存账单', async (t) => {
  let empty = true
  const { sync, service } = await upstream(t, ({ path, query }) => {
    if (path === '/project/info/triple') return { status: 503 }
    return result(!empty && query.month === '2026-02' ? [order('1', '2026-02-01')] : [])
  })
  assert.match((await sync()).message, /没有消费记录/)
  const saved = await service.saved(user)
  assert.equal(saved.user.phone, user.phone)
  assert.ok(!('name' in saved.campus))
  assert.equal(saved.campus.school, null)
  assert.equal(saved.records.length, 0)
  empty = false
  assert.equal((await sync()).records.length, 1)
})

test('密码登录使用趣智登录表单，验证失败不签发登录状态，同意后可同步', async (t) => {
  const { AuthService } = require('../backend/src/auth/auth.service.ts')
  let accepted = false
  const { campus, service, requests } = await upstream(t, ({ path }) => {
    if (path === '/user/login')
      return accepted
        ? result({
            userId: 22,
            telephone: user.phone,
            loginCode: 'fixture-grant',
            userAccount: { projectId: 11, accountId: 33 },
          })
        : { result: { success: false, errorCode: 33, errorMessage: 'ignored' } }
    return result([])
  })
  let identity
  const auth = new AuthService(
    { user: { upsert: async () => ({ id: user.sub, phone: user.phone, nickname: '测试' }) } },
    {
      signAsync: async (data) => {
        identity = data
        return 'test-only'
      },
    },
    campus,
  )
  await assert.rejects(auth.loginWithPassword(user.phone, '  '), /密码/)
  assert.equal(requests.length, 0)
  await assert.rejects(auth.loginWithPassword(user.phone, 'fixture'), /密码/)
  assert.equal(identity, undefined)
  accepted = true
  const login = await auth.loginWithPassword(user.phone, 'fixture')
  const request = requests[1]
  assert.equal(request.method, 'POST')
  assert.equal(request.path, '/user/login')
  assert.equal(request.form.type, '0')
  assert.equal(request.form.version, '1.1.11')
  assert.match(request.form.password, /^[A-F0-9]{10}$/)
  assert.deepEqual(request.query, {})
  assert.doesNotMatch(JSON.stringify([login, identity]), /fixture|password|loginCode/)
  assert.equal(login.importWindow, 300)
  const scope = { year: 2026, consent: true }
  await assert.rejects(service.sync(identity, { ...scope, password: 'fixture', consent: false }), /同意/)
  assert.equal(requests.length, 2)
  await service.sync(identity, { ...scope, useLogin: true })
  assert.equal((await service.saved(identity)).importWindow, 0)
  await service.sync(identity, { ...scope, password: 'fixture' })
  assert.equal(requests.filter((r) => r.path === '/user/login').length, 3)
  assert.ok(requests.every((r) => !r.path.includes('verification/code')))
})
test('密码校验有尝试上限，拒绝上游返回的其他手机号', async (t) => {
  const { campus, requests } = await upstream(t, () =>
    result({ userId: 22, telephone: '13800000008', userAccount: { projectId: 11, accountId: 33 } }),
  )
  await assert.rejects(campus.verifyPassword(user.phone, 'fixture'), /账户/)
  for (let i = 0; i < 4; i++) await assert.rejects(campus.verifyPassword(user.phone, 'fixture'))
  await assert.rejects(campus.verifyPassword(user.phone, 'fixture'), (e) => e.getStatus() === 429)
  assert.equal(requests.length, 5)
})
test('只有开关水时间成对且顺序正确时才推算时长，直接时长优先', () => {
  const base = Date.parse('2026-04-30T23:58:00+08:00')
  const { records } = normalizeHistory(
    [
      { orderId: 1, usageStartedAtMillis: base, closedAtMillis: base + 150000 },
      { orderId: 2, usageStartedAtMillis: base, consumeDate: '2026-05-01 00:05:00' },
      { orderId: 3, openedAt: '2026-05-10 10:00:00', closedAt: '2026-05-10 09:56:00' },
      {
        orderId: 4,
        usageStartedAtMillis: base,
        usageEndedAtMillis: base + 120000,
        usageDurationMillis: 180000,
      },
    ],
    2026,
  )
  assert.deepEqual(
    records.map((r) => (r.missingDuration ? null : r.durationMinutes)),
    [2.5, null, null, 3],
  )
})
test('按明确单位读取时长，保留重复账单中的有效时长，不把结算时间当关水时间', () => {
  const consumeDate = '2026-02-02 20:12:00'
  const cases = [
    { durationSeconds: 72 }, { usageDuration: '00:02:30' }, { useDuration: '1小时2分3秒' },
    { useStartTime: '2026-02-01 23:59:00', useEndTime: '2026-02-02 00:00:30' },
    { durationMinutes: '7分钟' }, { usageDurationMillis: '8000毫秒' },
    { useStartTime: consumeDate, payTime: '2026-02-02 20:25:00' },
    { useTimeStr: '08:23:00' }, { durationSeconds: -1 }, { usageDuration: 34567 },
  ]
  const data = cases.map((extra, orderId) => ({ consumeBillDTO: { orderId, consumeDate, ...extra } }))
  const { records } = normalizeHistory([...data, { orderId: 0, consumeDate }], 2026)
  assert.deepEqual(records.map(r => r.missingDuration ? null : r.durationMinutes),
    [1.2, 2.5, 62.05, 1.5, 7, 8 / 60, null, null, null, null])
})
test('广场封面按已发布的报告区分八种用水人格，水纹相同时也能区分，不返回明细', async () => {
  const { CommunityService } = require('../backend/src/community/community.service.ts')
  const summaries = [
    ...[23, 7, 15].map((hour) => ({ hourStats: [{ hour, count: 10 }] })),
    { durationCount: 10, totalDuration: 50 },
    { durationCount: 10, totalDuration: 230 },
    { locationStats: [3, 3, 4].map((count) => ({ count })) },
    { monthStats: Array.from({ length: 10 }, () => ({ count: 1 })) },
    {},
  ]
  const rows = summaries.map((stats, i) => ({
    id: String(i),
    summary: { year: 2026, totalUsageCount: 10, personality: { name: '晨间露珠' }, ...stats },
    likes: [],
    _count: { likes: 0, messages: 0 },
  }))
  const service = new CommunityService({
    user: { findUnique: async () => ({ campusSchool: '演示校园', campusSyncedAt: new Date() }) },
    report: { findMany: async () => rows },
  })
  const feed = await service.feed(12, 'viewer')
  for (const [i, post] of feed.entries()) {
    assert.deepEqual(post.summary, {
      year: 2026, totalUsageCount: 10, personality: { name: '晨间露珠' }, buddyIndex: i,
    })
  }
  rows.reverse()
  assert.deepEqual((await service.feed(12, 'viewer', true)).map((p) => p.summary.buddyIndex), [7, 6, 5, 4, 3, 2, 1, 0])
})

test('公开榜不受动态条数限制，同一人只取最新记录，缺失指标为空', async () => {
  const { CommunityService } = require('../backend/src/community/community.service.ts')
  const row = (id, uid) => ({
    id,
    userId: uid,
    nickname: '测试',
    likes: uid === 'alice' ? [{ reportId: id }] : [],
    _count: { likes: 5 },
    source: 'qzxy',
    summary: {
      source: 'qzxy',
      year: 2026,
      totalUsageCount: 2,
      activeDays: 1,
      totalAmount: 3.14,
      amountCount: 2,
      totalDuration: 0,
      durationCount: 0,
      water: { missing: 2 },
      hourStats: [{ count: 1 }, { count: 1 }],
    },
  })
  const service = new CommunityService({
    user: { findUnique: async () => ({ campusSchool: '演示校园', campusSyncedAt: new Date() }) },
    report: {
      findMany: async (opts) => {
        assert.equal(opts.where.school, '演示校园')
        assert.equal(opts.where.visibility, 'PUBLIC')
        assert.equal(opts.where.year, 2026)
        assert.equal(opts.take, undefined)
        assert.equal(opts.where.source, 'qzxy')
        return [
          row('new', 'alice'),
          row('old', 'alice'),
          ...Array.from({ length: 15 }, (_, i) => row('r' + i, 'author' + i)),
        ]
      },
    },
  })
  const board = await service.rankings('alice')
  assert.equal(board.length, 16)
  assert.equal(board[0].id, 'new')
  assert.equal(board[0].amount, 3.14)
  assert.equal(board[0].mine, true)
  assert.equal(board[0].liked, true)
  assert.equal(board[0].likes, 5)
  assert.equal(board[1].liked, false)
  assert.equal(board[0].duration, null)
  assert.equal(board[0].water, null)
  assert.equal(board[0].busiestHour, 1)
  assert.equal(board[1].mine, false)
  assert.ok(!('userId' in board[0]))
})
