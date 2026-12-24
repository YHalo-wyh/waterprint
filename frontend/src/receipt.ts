import { averageYuan, formatYuan, type Receipt, type Report } from './report'

export async function loadReceiptArt() {
  const css = getComputedStyle(document.documentElement)
  const token = (key: string) => css.getPropertyValue('--' + key).trim()
  const drop = new Image(),
    mark = new Image()
  drop.src = '/art/campus-drop.webp'
  mark.src = '/art/waterprint.svg'
  await Promise.allSettled([
    drop.decode?.(),
    mark.decode?.(),
    document.fonts?.load('680 76px ' + token('font-display'), '校园热水小票'),
    document.fonts?.load('500 40px ' + token('font-body'), '水迹 Waterprint 2026'),
  ])
  return { drop, mark }
}

// Both sides can be printed without waiting for optional artwork or web fonts.
export function drawReceipt(
  canvas: HTMLCanvasElement,
  bill: Receipt,
  art?: Awaited<ReturnType<typeof loadReceiptArt>>,
  months?: Report['monthStats'],
) {
  const css = getComputedStyle(document.documentElement)
  const token = (key: string) => css.getPropertyValue('--' + key).trim()
  canvas.width = 1080
  canvas.height = 1440
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器无法生成小票图片。')
  const c = ctx
  function line(
    str: string,
    x: number,
    y: number,
    size: number,
    color = 'ink',
    weight = 500,
    align: CanvasTextAlign = 'left',
    font = 'body',
    limit = 820,
  ) {
    c.fillStyle = token(color)
    c.font = weight + ' ' + size + 'px ' + token('font-' + font)
    c.textAlign = align
    c.fillText(str, x, y, limit)
  }
  function rule(y: number, dotted = false) {
    c.save()
    c.strokeStyle = token(dotted ? 'track' : 'inkline')
    c.lineWidth = 3
    if (dotted) c.setLineDash([12, 12])
    c.beginPath()
    c.moveTo(138, y)
    c.lineTo(942, y)
    c.stroke()
    c.restore()
  }
  const paper = new Path2D()
  paper.moveTo(60, 50)
  for (let i = 0; i < 40; i++) {
    paper.lineTo(72 + i * 24, 62)
    paper.lineTo(84 + i * 24, 50)
  }
  paper.arc(1020, 934, 34, -Math.PI / 2, Math.PI / 2, true)
  paper.lineTo(1020, 1390)
  for (let i = 0; i < 40; i++) {
    paper.lineTo(1008 - i * 24, 1378)
    paper.lineTo(996 - i * 24, 1390)
  }
  paper.arc(60, 934, 34, Math.PI / 2, -Math.PI / 2, true)
  paper.closePath()
  c.save()
  c.shadowBlur = 36
  c.shadowOffsetY = 14
  c.shadowColor = token('dust')
  const wash = c.createLinearGradient(0, 55, 0, 1380)
  wash.addColorStop(0, token('sky'))
  wash.addColorStop(0.32, token('white'))
  wash.addColorStop(0.7, token('white'))
  wash.addColorStop(1, token('sky'))
  c.fillStyle = wash
  c.fill(paper)
  c.restore()
  c.save()
  c.clip(paper)
  // Engraved wave lines on the tear-off edge and behind the drop.
  for (let i = 0; i < 19; i++) {
    c.beginPath()
    c.moveTo(48, 339 + i * 5)
    c.bezierCurveTo(420, 266 + i * 11, 620, 504 - i * 3, 1032, 226 + i * 9)
    c.moveTo(48, 1234 + i * 8)
    c.bezierCurveTo(440, 1450 - i * 2, 670, 1056 + i * 17, 1032, 1285 + i * 6)
    c.strokeStyle = token(i % 3 ? 'track' : 'current')
    c.globalAlpha = 0.41
    c.lineWidth = 1.7
    c.stroke()
  }
  c.restore()
  if (art?.mark.naturalWidth) c.drawImage(art.mark, 137, 126, 52, 56)
  line('水迹 Waterprint', 205, 170, 41, 'blue', 600)
  line(String(bill.year), 941, 174, 59, 'blue', 500, 'right', 'number')
  if (art?.drop.naturalWidth) c.drawImage(art.drop, 680, 200, 256, 256)
  if (months) {
    line('每月用水次数', 134, 291, 77, 'ink', 680, 'left', 'display')
    rule(474)
    const peak = Math.max(1, ...months.map((m) => m.count))
    months.forEach(({ month, count }, i) => {
      const x = 171 + i * 67
      const height = Math.max(7, (count / peak) * 228)
      const color = count === peak ? 'blue' : count ? 'track' : 'ice'
      c.fillStyle = token(color)
      c.beginPath()
      if (c.roundRect) c.roundRect(x - 20, 803 - height, 40, height, 20)
      else c.rect(x - 20, 803 - height, 40, height)
      c.fill()
      line(String(count), x, 780 - height, 32, count === peak ? 'blue' : 'muted', 600, 'center', 'number', 60)
      line(String(month), x, 865, 34, 'muted', 500, 'center')
    })
    rule(934, true)
    line('单月最多', 138, 1039, 42, 'ink')
    line('全年 ' + bill.count + ' 笔', 942, 1039, 36, 'muted', 400, 'right')
    line(peak + ' 次', 134, 1198, 134, 'blue', 550, 'left', 'number', 804)
    return
  }
  line('校园热水小票', 134, 291, 77, 'ink', 680, 'left', 'display')
  rule(474)
  const fields = [
    ['有记录的月份', bill.months + ' 个月'],
    ['热水使用天数', bill.days + ' 天'],
    ['账单笔数', bill.count + ' 笔'],
    ['平均每笔', '约 ' + averageYuan(bill.amount, bill.count) + ' 元'],
  ]
  fields.forEach(([title, value], i) => {
    line(title, 138, 559 + 101 * i, 42, 'muted', 400)
    line(value, 942, 559 + 101 * i, 50, 'ink', 500, 'right', 'number', 435)
  })
  rule(934, true)
  line('热水花费合计', 138, 1039, 42, 'ink')
  const source = bill.source === 'demo' ? '示例数据' : bill.source === 'qzxy' ? '趣智校园' : '本地记录'
  line(source, 942, 1039, 36, 'muted', 400, 'right')
  line('¥', 132, 1198, 85, 'blue', 500)
  line(formatYuan(bill.amount), 210, 1198, 151, 'blue', 500, 'left', 'number', 734)
}

export function receiptImage(paper: HTMLCanvasElement) {
  const image = document.createElement('canvas')
  image.width = paper.width
  image.height = paper.height
  const c = image.getContext('2d')!
  const css = getComputedStyle(document.documentElement)
  const bg = c.createLinearGradient(0, 0, 1080, 1440)
  bg.addColorStop(0, css.getPropertyValue('--ice'))
  bg.addColorStop(0.55, css.getPropertyValue('--glint'))
  bg.addColorStop(1, css.getPropertyValue('--blue'))
  c.fillStyle = bg
  c.fillRect(0, 0, image.width, image.height)
  c.drawImage(paper, 0, 0)
  return image.toDataURL('image/png')
}
