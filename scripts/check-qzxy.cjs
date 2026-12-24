// Read-only check: don't print the configuration, upstream URL or individual orders.
const { resolve } = require('node:path')
const { existsSync, readFileSync } = require('node:fs')
const { parseEnv } = require('node:util')
const local = resolve(__dirname, '../backend/.env.local')
const settings = existsSync(local) ? parseEnv(readFileSync(local, 'utf8')) : {}
const file = process.env.QZXY_CONFIG_FILE || settings.QZXY_CONFIG_FILE
require('ts-node').register({ project: resolve(__dirname, '../backend/tsconfig.json'), transpileOnly: true })
const { normalizeHistory } = require('../backend/src/sync/qzxy.ts')
const { billMonths, fetchHistory } = require('../backend/src/sync/qzxy-client.ts')

const { REPORT_YEAR } = require('../backend/src/report-year.ts')
async function run() {
  const year = Number(process.argv[2] ?? REPORT_YEAR)
  const months = billMonths(year)
  if (!file) {
    console.error('请在本机 backend/.env.local 中设置 QZXY_CONFIG_FILE 为本人导出配置的路径。未发送请求。')
    process.exitCode = 1
    return
  }
  const config = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  const rows = await fetchHistory(config, year)
  const { records, ...skipped } = normalizeHistory(rows, year)
  console.log(
    JSON.stringify({
      year,
      months: months.length,
      received: rows.length,
      ...skipped,
      selected: records.length,
      withClockTime: records.filter((row) => !row.dateOnly).length,
      withDuration: records.filter((row) => !row.missingDuration).length,
      withLiters: records.filter((row) => row.liters != null).length,
      withLocation: records.filter((row) => row.location).length,
      withDeviceName: records.filter((row) => row.device).length,
      withAmount: records.filter((row) => !row.missingAmount).length,
    }),
  )
}
run().catch((err) => {
  console.error(typeof err.getStatus === 'function' ? err.message : '接口测试失败，请检查本机配置。')
  process.exitCode = 1
})
