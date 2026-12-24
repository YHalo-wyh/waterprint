// Dedicated, randomly named PostgreSQL schema and a loopback-only campus fixture.
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { readFileSync } = require('node:fs')
const { randomUUID } = require('node:crypto')
const { once } = require('node:events')
const { createServer } = require('node:http')
const { PrismaClient } = require('@prisma/client')
const sharp = require('sharp')

async function main() {
  assert(process.env.DATABASE_URL, '请提供测试用 PostgreSQL 的 DATABASE_URL')
  const url = new URL(process.env.DATABASE_URL)
  const schema = 'water_test_' + randomUUID().replaceAll('-', '')
  url.searchParams.set('schema', schema)
  process.env.DATABASE_URL = url.toString()
  process.env.JWT_SECRET = randomUUID()
  process.env.NODE_ENV = 'test'
  process.env.COMMUNITY_MODERATORS = ''
  const pg = new PrismaClient()
  const projects = { 3: 23, 4: 24 }
  const schools = { 22: '演示校园', 23: '第二大学' }
  let usageDurationSeconds
  const campus = createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost')
    const month = u.searchParams.get('month')
    let form = ''
    for await (const part of req) form += part
    const telephone = new URLSearchParams(form).get('telephone')
    const data =
      u.pathname === '/user/login' && /^1380000000[1-6]$/.test(telephone)
        ? {
            telephone,
            userId: 11,
            loginCode: 'local-only',
            userAccount: { projectId: projects[telephone.at(-1)] ?? 22, accountId: 33 },
          }
        : month && u.searchParams.get('projectId') === '24'
          ? []
          : month
            ? [
                {
                  consumeBillDTO: {
                    orderId: month,
                    consumeDate: month + '-01 06:10:00',
                    consumeMoney: u.searchParams.get('projectId') === '23' ? '0.60' : '0.24',
                    deviceName: 'private-device',
                    usageDurationSeconds,
                  },
                },
              ]
            : { projectName: schools[req.headers['config-project']] }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ success: true, errorCode: 0, data }))
  })
  const preview = process.argv.includes('--preview')
  let app, stream
  try {
    execFileSync(
      process.execPath,
      [
        require.resolve('prisma/build/index.js'),
        'db',
        'push',
        '--schema',
        'backend/prisma/schema.prisma',
        '--skip-generate',
      ],
      { stdio: 'pipe' },
    )
    campus.listen(0, '127.0.0.1')
    await once(campus, 'listening')
    process.env.QZXY_API_BASE = 'http://127.0.0.1:' + campus.address().port
    app = await require('../backend/dist/main.js').createApp()
    await app.listen(preview ? Number(process.env.TEST_PREVIEW_PORT || 4173) : 0, '127.0.0.1')
    const base = (await app.getUrl()) + '/api'
    async function api(path, token, method = 'GET', body, status) {
      const r = await fetch(base + path, {
        method,
        headers: {
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...(token ? { authorization: 'Bearer ' + token } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      })
      const value = await r.json()
      if (status) assert.equal(r.status, status, path + ' ' + JSON.stringify(value.message))
      else assert.ok(r.ok, path + ' ' + r.status + ' ' + JSON.stringify(value.message))
      return value
    }
    const unsigned = { phone: '13800000006', provider: 'qzxy' }
    for (const consent of [false, undefined, 'true']) {
      const body = { ...unsigned, consent }
      await api('/auth/password', null, 'POST', { ...body, password: 'testing' }, 400)
      await api('/auth/request-code', null, 'POST', body, 400)
      await api('/auth/verify-code', null, 'POST', { ...body, code: '123456' }, 400)
    }
    const login = (i) =>
      api('/auth/password', null, 'POST', {
        phone: '1380000000' + i,
        provider: 'qzxy',
        password: 'testing',
        consent: true,
      })
    const a = await login(1),
      b = await login(2)
    const A = a.accessToken,
      B = b.accessToken
    const wall = '/community/messages'
    assert.equal(a.user.nickname, '138****0001')
    const C = (await login(3)).accessToken,
      D = (await login(4)).accessToken
    const message = { text: '新的一年，想在每个周末看日出。' }
    const sync = (token) => api('/sync/qzxy', token, 'POST', { year: 2026, consent: true, useLogin: true })
    await api(wall, null, 'GET', undefined, 401)
    await api(wall, A, 'GET', undefined, 403)
    await api('/community/rankings', A, 'GET', undefined, 403)
    assert.equal((await sync(A)).campus.school, '演示校园')
    await sync(B)
    assert.equal((await sync(C)).campus.school, '第二大学')
    assert.equal((await sync(D)).campus.school, null)
    await api(wall, D, 'POST', message, 403)
    const price = (value, status) => api('/sync/qzxy/price', A, 'PATCH', { price: value }, status)
    for (const bad of [0, -1, 1e-8, '0.03', undefined]) await price(bad, 400)
    await price(0.02)
    assert.equal((await api('/sync/qzxy/saved', A)).campus.price, 0.02)
    assert.equal((await api('/sync/qzxy/saved', B)).campus.price, null)
    const signature = '愿每次出发都有晴天。'
    await api('/auth/profile', A, 'PATCH', { nickname: '清晨小雨', signature: a.user.phone }, 400)
    await api('/auth/profile', A, 'PATCH', { nickname: '清晨小雨', signature })
    assert.equal((await api('/sync/qzxy/saved', A)).user.signature, signature)
    await api(wall, null, 'POST', message, 401)
    await api('/auth/profile', A, 'PATCH', { nickname: '清晨小雨' })
    const avatar = (
      await sharp({ create: { width: 60, height: 40, channels: 3, background: '#4488cc' } })
        .png()
        .toBuffer()
    ).toString('base64')
    const { avatarKey } = await api('/auth/avatar', A, 'PUT', { image: avatar })
    const photo = await fetch(base + '/auth/avatar/' + avatarKey)
    assert.equal(photo.headers.get('content-type'), 'image/webp')
    const metadata = await sharp(Buffer.from(await photo.arrayBuffer())).metadata()
    assert.equal(metadata.width, 192)
    assert.equal(metadata.exif, undefined)
    await api('/auth/avatar', B, 'PUT', { image: Buffer.from('not an image').toString('base64') }, 400)
    stream = new AbortController()
    const live = await fetch(base + '/community/events', {
      headers: { authorization: 'Bearer ' + B },
      signal: AbortSignal.any([stream.signal, AbortSignal.timeout(10000)]),
    })
    const reader = live.body.getReader()
    const { id } = await api(wall, A, 'POST', message)
    let events = ''
    while (!events.includes('refresh')) {
      const chunk = await reader.read()
      assert(!chunk.done)
      events += Buffer.from(chunk.value).toString()
    }
    stream.abort()
    await api(wall, A, 'POST', message, 429)
    assert.equal((await api(wall, C)).items.length, 0)
    await api(wall + '/' + id + '/like', C, 'POST', undefined, 404)
    await api(wall + '/' + id + '/flag', C, 'POST', undefined, 404)
    await api(wall, C, 'POST', { ...message, school: '演示校园' }, 400)
    await api(wall, B, 'POST', { ...message, text: ' ' }, 400)
    await api(wall, B, 'POST', { ...message, text: 'a'.repeat(161) }, 400)
    await api(wall, B, 'POST', { ...message, text: a.user.phone }, 400)
    const first = (await api(wall, B)).items[0]
    assert.equal(first.text, message.text)
    assert.equal(first.avatarKey, avatarKey)
    assert(!first.mine && !('danmaku' in first))
    assert.doesNotMatch(JSON.stringify(first), /phone|1380000|userId|private-device|loginCode/)
    assert.equal((await api(wall + '?scope=mine', A)).items[0].id, id)
    await api(wall + '/' + id, B, 'DELETE', undefined, 404)
    const like = wall + '/' + id + '/like'
    for (const r of await Promise.all([api(like, B, 'POST'), api(like, B, 'POST')])) assert.equal(r.likes, 1)
    assert.equal((await api(wall, B)).items[0].liked, true)
    assert.equal((await api(like, B, 'DELETE')).likes, 0)
    await api(wall + '/' + id + '/flag', B, 'POST')
    await api(wall + '?scope=review', B, 'GET', undefined, 403)
    process.env.COMMUNITY_MODERATORS = a.user.id
    assert.equal((await api(wall + '?scope=review', A)).items[0].id, id)
    await api(wall + '/' + id + '/flag', A, 'DELETE')
    process.env.COMMUNITY_MODERATORS = ''
    for (const payload of [{ records: [] }, { config: {} }])
      await api('/sync/qzxy', A, 'POST', { year: 2026, consent: true, useLogin: true, ...payload }, 400)
    assert.equal(
      (await api('/sync/qzxy', A, 'POST', { year: 2026, consent: true, password: 'testing' })).campus.price,
      0.02,
    )
    await api('/reports', A, 'POST', { year: 2026, summary: {} }, 400)
    const report = await api('/reports', A, 'POST', { year: 2026, flow: 9 })
    const path = '/reports/' + report.id
    await api(path, null, 'GET', undefined, 404)
    await api(path + '/publish', B, 'POST', undefined, 404)
    await api(path + '/publish', A, 'POST')
    const summary = await api(path)
    const previous = await api('/reports', A, 'POST', { year: 2026 })
    await pg.report.update({
      where: { id: previous.id },
      data: { visibility: 'PUBLIC', publishedAt: new Date('2025-01-01') },
    })
    const upgrade = readFileSync('backend/prisma/one-public-report.sql', 'utf8')
    assert(/^water_test_[a-f0-9]{32}$/.test(schema))
    execFileSync(process.execPath, [
      require.resolve('prisma/build/index.js'), 'db', 'execute', '--schema', 'backend/prisma/schema.prisma', '--stdin',
    ], { input: 'SET search_path TO "' + schema + '";\n' + upgrade })
    await api('/reports/' + previous.id, null, 'GET', undefined, 404)
    assert.equal((await pg.report.findUnique({ where: { id: previous.id } })).visibility, 'PRIVATE')
    assert.equal((await api('/community?mine=1', A)).length, 1)
    assert.doesNotMatch(JSON.stringify(summary), /1380000|userId|private-device|loginCode/)
    assert(summary.summary.totalUsageCount > 0)
    assert.equal(summary.summary.water.priced, summary.summary.totalUsageCount * 12)
    await price(null)
    assert.equal((await api('/sync/qzxy/saved', A)).campus.price, null)
    assert.equal((await api(path)).summary.water.price, 0.02)
    const standard = await api('/reports', B, 'POST', { year: 2026 })
    const link = await api('/reports/links', B, 'POST', { year: 2026 })
    const linkPath = '/reports/' + link.id
    assert.equal((await api(linkPath)).visibility, 'LINK')
    assert(!(await api('/community', A)).some((r) => r.id === link.id))
    assert(!(await api('/community/rankings', A)).some((r) => r.id === link.id))
    await api(linkPath + '/publish', B, 'POST', undefined, 404)
    await api(wall + '?reportId=' + link.id, A, 'GET', undefined, 404)
    await api('/reports/links/revoke', A, 'POST')
    assert.equal((await api(linkPath)).visibility, 'LINK')
    assert.equal((await api('/reports/links/revoke', B, 'POST')).count, 1)
    await api(linkPath, null, 'GET', undefined, 404)
    const standardPath = '/reports/' + standard.id
    await api(standardPath + '/publish', B, 'POST')
    const restored = (await api(standardPath)).summary
    assert.equal(restored.water.priceSource, 'reference')
    assert.equal(restored.water.price, 0.027)
    assert.equal(restored.water.priced, (8889 * restored.totalUsageCount) / 1000)
    assert.equal(restored.totalAmount, summary.summary.totalAmount)
    await api(standardPath + '/withdraw', B, 'POST')
    assert(!JSON.stringify(summary).includes(signature))
    assert.equal((await api('/community/rankings', B))[0].signature, signature)
    assert.deepEqual(await api('/community', C), [])
    assert.deepEqual(await api('/community/rankings', C), [])
    await api('/community/' + report.id + '/like', C, 'POST', undefined, 404)
    await api(wall + '?reportId=' + report.id, C, 'GET', undefined, 404)
    await api(wall, C, 'POST', { ...message, reportId: report.id }, 404)
    await api('/community/' + report.id + '/like', B, 'POST')
    const card = (await api('/community', B))[0]
    assert.equal(card.signature, signature)
    assert.equal(card.liked, true)
    const { classifyBuddy } = require('../backend/dist/reports/buddy.js')
    assert.equal(card.summary.buddyIndex, classifyBuddy(summary.summary).index)
    assert.equal(card.summary.hourStats, undefined)
    const liked = (await api('/community/rankings', B))[0]
    assert.equal(liked.liked, true)
    assert.equal(liked.likes, 1)
    assert.equal((await api('/community/rankings', A))[0].liked, false)
    assert.equal((await api('/community?sort=popular&cursor=' + report.id, B)).length, 0)
    assert.equal((await api('/community?mine=1', B)).length, 0)
    await api('/community/' + report.id + '/like', B, 'DELETE')
    assert.equal((await api('/community/rankings', B))[0].likes, 0)
    assert.equal((await api('/community/rankings', A))[0].mine, true)
    const post = await api(wall, B, 'POST', {
      text: '早起打卡成功，明天继续。',
      reportId: report.id,
    })
    const comment = (await api(wall + '?reportId=' + report.id, A)).items[0]
    assert.equal(comment.id, post.id)
    assert.equal(comment.nickname, '138****0002')
    assert(!JSON.stringify(comment).includes(b.user.phone))
    assert.equal((await api(wall, A)).items.length, 1)
    await api('/community/' + report.id + '/like', B, 'POST')
    await api('/auth/profile', A, 'PATCH', { nickname: '清晨小雨', signature: '签名已更新' })
    assert.equal((await api('/community', B))[0].signature, '签名已更新')
    const update = async () => {
      const draft = await api('/reports', A, 'POST', { year: 2026 })
      return api('/reports/' + draft.id + '/publish', A, 'POST')
    }
    for (const result of await Promise.all([update(), update()])) {
      assert.equal(result.id, report.id)
      assert.equal(result.updated, true)
    }
    const refreshed = await api('/community?mine=1', A)
    assert.equal(refreshed.length, 1)
    assert.equal(refreshed[0].likes, 1)
    assert.equal(refreshed[0].messages, 1)
    assert.equal((await api(path)).summary.water.price, 0.027)
    assert.equal((await api(wall + '?reportId=' + report.id, B)).items[0].id, post.id)
    await api('/community/' + report.id + '/like', B, 'DELETE')
    await api('/auth/profile', A, 'PATCH', { nickname: '清晨小雨', signature })
    // An account changing schools can receive the same order IDs at its new campus.
    const fifth = await login(5)
    const E = fifth.accessToken
    const before = await sync(E)
    assert.ok(before.records.length && before.records.every((row) => row.amount === 0.24))
    // Emulate a database created before order keys were tied to a campus project.
    await pg.$executeRaw`UPDATE "UsageRecord"
      SET "externalId" = split_part("externalId", ':', 2), raw = raw - 'projectId'
      WHERE "userId" = ${fifth.user.id}`
    await api('/sync/qzxy/price', E, 'PATCH', { price: 0.027 })
    const resync = () => api('/sync/qzxy', E, 'POST', { year: 2026, consent: true, password: 'testing' })
    const originalName = schools[22]
    delete schools[22]
    const cached = await resync()
    assert.equal(cached.imported, 0)
    assert.deepEqual(cached.records, before.records)
    assert.equal(cached.campus.school, originalName)
    assert.equal(cached.campus.price, 0.027)
    schools[22] = originalName
    projects[5] = 24
    const unidentified = await resync()
    assert.equal(unidentified.campus.school, null)
    assert.equal(unidentified.campus.price, null)
    assert.deepEqual(unidentified.records, [])
    await api(wall, E, 'GET', undefined, 403)
    projects[5] = 23
    const changed = await resync()
    assert.equal(changed.campus.school, schools[23])
    assert.equal(changed.records.length, before.records.length)
    assert.ok(changed.records.every((row) => row.amount === 0.6))
    assert.deepEqual(await api('/community/rankings', E), [])
    projects[5] = 22
    assert.deepEqual((await resync()).records, before.records)
    usageDurationSeconds = 150
    const filled = await api('/sync/qzxy', B, 'POST', { year: 2026, consent: true, password: 'testing' })
    assert.equal(filled.imported, 0)
    assert.equal(filled.records.length, before.records.length)
    assert.ok(filled.records.every(r => !r.missingDuration && r.durationMinutes === 2.5))
    assert.ok((await api('/sync/qzxy/saved', A)).records.every(r => r.missingDuration))
    usageDurationSeconds = undefined
    projects[6] = 26
    schools[26] = '云南大学'
    const sixth = await login(6)
    const F = sixth.accessToken
    const yunnan = await api('/sync/qzxy', F, 'POST', { year: 2026, consent: true, useLogin: true, price: 0.02 })
    assert.equal(yunnan.campus.price, null)
    await api('/sync/qzxy/price', F, 'PATCH', { price: 0.02 }, 400)
    await pg.user.update({ where: { id: sixth.user.id }, data: { campusPrice: 0.02 } })
    assert.equal((await api('/sync/qzxy/saved', F)).campus.price, null)
    const publishOnce = async () => {
      const draft = await api('/reports', F, 'POST', { year: 2026 })
      return api('/reports/' + draft.id + '/publish', F, 'POST')
    }
    const both = await Promise.all([publishOnce(), publishOnce()])
    assert.equal(both[0].id, both[1].id)
    assert.equal((await api('/community', F)).length, 1)
    assert.equal((await api('/reports/' + both[0].id)).summary.water.price, 0.027)
    if (preview) {
      console.log('TEST_PREVIEW_READY')
      await once(process.stdin, 'data')
      process.stdin.pause()
    }
    await api('/auth/profile', A, 'PATCH', { nickname: '清晨小雨', signature: '' })
    assert.equal((await api('/community', B))[0].signature, null)
    assert.equal((await api('/community/rankings', B))[0].signature, null)
    await api(path + '/withdraw', B, 'POST', undefined, 404)
    await api(path + '/withdraw', A, 'POST')
    await api(path, null, 'GET', undefined, 404)
    await api(wall + '?reportId=' + report.id, B, 'GET', undefined, 404)
    assert.equal((await api(wall + '?scope=mine', B)).items.length, 0)
    await api(wall + '/' + id, A, 'DELETE')
    await api('/auth/avatar', A, 'DELETE')
    assert.equal((await fetch(base + '/auth/avatar/' + avatarKey)).status, 404)
    console.log(
      'PASS school boundaries + price + signatures + PostgreSQL + HTTP + SSE + avatars + messages + likes + moderation + reports',
    )
  } finally {
    stream?.abort()
    if (app) await app.close()
    campus.close()
    assert(/^water_test_[a-f0-9]{32}$/.test(schema))
    await pg.$executeRawUnsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE')
    await pg.$disconnect()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
