<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { networkScope, reportEntry, shareOrigins, shareLink } from './shareLink'
import Icon from './Icon.vue'
import { formatDuration, formatYuan, formatLiters, litersOf, waterFor, two, type Report } from './report'
import { waterBuddy, portraits } from './buddy'
const props = defineProps<{
  report: Report
  name: string
  linkId?: string
  createLink?: () => Promise<string>
  publicCard?: boolean
  revokeLinks?: () => Promise<void>
}>()
const emit = defineEmits<{ notice: [msg: string] }>()
const r = props.report
const buddy = waterBuddy(r)
const water = waterFor(r)
const months = r.monthStats
const peak = months.reduce((a, b) => (a.count >= b.count ? a : b))
const activeMonths = months.filter((m) => m.count).length
const hours = r.hourStats?.filter((h) => h.count)
const best = hours?.length ? hours.reduce((a, b) => (a.count >= b.count ? a : b)) : null
const metrics = [
  ['用水天数', r.activeDays + ' 天'],
  ['用水次数', r.totalUsageCount + ' 次'],
  ...(r.amountCount !== 0
    ? [
        [
          r.amountCount != null && r.amountCount < r.totalUsageCount ? '已知花费' : '热水花费',
          '¥' + formatYuan(r.totalAmount),
        ],
      ]
    : []),
  ...(water
    ? [
        [
          water.missing ? '已知用水量' : '热水总量',
          (water.minutes || water.priced != null ? '约 ' : '') +
            formatLiters(litersOf(water, water.flow)) +
            ' 升',
        ],
      ]
    : []),
  ...(r.totalDuration > 0
    ? [[r.durationCount === r.totalUsageCount ? '用水时长' : '已知时长', formatDuration(r.totalDuration)]]
    : []),
  ...(best ? [['最常用水', two(best.hour) + ':00–' + two((best.hour + 1) % 24) + ':00']] : []),
  ['活跃月份', activeMonths + ' 个月'],
  ['日均次数', +(r.totalUsageCount / r.activeDays).toFixed(1) + ' 次'],
  ['单日最多', r.peakDay.count + ' 次'],
  ['年度水纹', r.personality.name],
].slice(0, 6)
const caption = metrics.map(([key, value]) => key + ' ' + value).join('，')
const card = ref<HTMLElement>()
const preview = ref(''),
  failed = ref(false),
  copying = ref(false),
  fallback = ref('')
const origin = shareOrigins()[0]
const hint = networkScope(origin)
const isPersonal = r.source === 'qzxy' && !props.linkId
const confirming = ref(false)
const revoking = ref(false)
async function revoke() {
  if (!props.revokeLinks || copying.value || revoking.value) return
  revoking.value = true
  try {
    await props.revokeLinks()
    fallback.value = ''
    emit('notice', '已撤回全部私享链接，广场发布的报告保持不变。')
  } catch (e) {
    emit('notice', (e as Error).message)
  } finally {
    confirming.value = false
    revoking.value = false
  }
}
async function copy() {
  if (copying.value || revoking.value) return
  confirming.value = false
  copying.value = true
  try {
    if (isPersonal && !props.createLink) throw new Error('暂时无法生成私享链接。')
    const id = props.linkId || (isPersonal ? await props.createLink?.() : undefined)
    const value = shareLink(origin, id)
    try {
      await navigator.clipboard.writeText(value)
      fallback.value = ''
      emit('notice', '链接已复制。')
    } catch {
      fallback.value = value
      emit('notice', '请长按下方地址复制。')
    }
  } catch (e) {
    emit('notice', (e as Error).message)
  } finally {
    copying.value = false
  }
}
function download() {
  if (!preview.value) return
  const link = document.createElement('a')
  link.href = preview.value
  link.download = 'waterprint-' + r.year + '-annual.png'
  link.click()
}
onBeforeUnmount(() => {
  if (preview.value) URL.revokeObjectURL(preview.value)
})
onMounted(async () => {
  try {
    const node = document.createElement('canvas')
    node.width = 1080
    node.height = 1536
    const css = getComputedStyle(card.value!)
    const type = css.getPropertyValue('--font-body').trim()
    const mark = new Image(),
      portrait = new Image()
    mark.src = '/art/waterprint.svg'
    portrait.src = portraits[buddy.index]
    const { default: QRCode } = await import('qrcode')
    const url = reportEntry(origin)
    const modules = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules.size
    const qr = await QRCode.toCanvas(url, {
      errorCorrectionLevel: 'M',
      margin: 4,
      // Keep whole modules and a four-module quiet zone even on small previews.
      scale: Math.max(1, Math.floor(300 / (modules + 8))),
      color: { dark: '#062c5f', light: '#ffffff' },
    })
    await Promise.all([
      portrait.decode(),
      mark.decode(),
      document.fonts.load('650 50px ' + type, '用水年度报告 ' + buddy.name + ' 2026'),
      document.fonts.load('500 32px ' + type, buddy.line),
      document.fonts.ready,
    ])
    if (!card.value) return
    const c = node.getContext('2d')!
    const ink = '#082f63',
      blue = '#075ade',
      muted = '#3b638e'
    function text(
      value: string,
      x: number,
      y: number,
      size: number,
      color = ink,
      weight = 600,
      width = 940,
      align: CanvasTextAlign = 'left',
    ) {
      c.font = weight + ' ' + size + 'px ' + type
      // Fit long values without squeezing the rounded glyphs horizontally.
      const measured = c.measureText(value).width
      if (measured > width) c.font = weight + ' ' + Math.floor((size * width) / measured) + 'px ' + type
      c.fillStyle = color
      c.textAlign = align
      c.fillText(value, x, y)
    }
    function panel(x: number, y: number, w: number, h: number, radius: number, fill: string) {
      c.beginPath()
      c.roundRect(x, y, w, h, radius)
      c.fillStyle = fill
      c.fill()
    }
    const bg = c.createLinearGradient(0, 0, 420, 1450)
    bg.addColorStop(0, '#f9fdff')
    bg.addColorStop(0.44, '#ddf2ff')
    bg.addColorStop(1, '#f8fdff')
    c.fillStyle = bg
    c.fillRect(0, 0, 1080, 1536)
    const glow = c.createRadialGradient(811, 305, 35, 811, 305, 430)
    glow.addColorStop(0, buddy.light)
    glow.addColorStop(1, '#ffffff00')
    c.fillStyle = glow
    c.fillRect(0, 0, 1080, 820)
    c.drawImage(mark, 64, 56, 48, 52)
    text('水迹 Waterprint', 127, 96, 36)
    text(
      props.publicCard ? '2026 · 校园广场公开报告' : r.source === 'demo' ? '2026 · 示例报告' : '2026 · 趣智校园年度报告',
      1014,
      94,
      33,
      blue,
      600,
      500,
      'right',
    )
    for (let i = 0; i < 13; i++) {
      c.beginPath()
      c.moveTo(-5, 486 + i * 6)
      c.bezierCurveTo(430, 342 + i * 7, 670, 652 - i * 10, 1085, 400 + i * 10)
      c.strokeStyle = '#399ff940'
      c.lineWidth = 1.8
      c.stroke()
    }
    text(props.name + ' 的用水人格', 68, 208, 36, muted, 500, 480)
    text(buddy.name, 60, 332, 106, ink, 700, 530)
    text(buddy.line, 68, 410, 32, ink, 500, 565)
    c.drawImage(portrait, 608, 114, 406, 406)
    panel(48, 552, 984, 385, 46, '#ffffffed')
    metrics.forEach(([label, value], i) => {
      const x = 220 + (i % 3) * 320,
        y = 631 + Math.floor(i / 3) * 178
      text(label, x, y, 34, muted, 500, 270, 'center')
      text(value, x, y + 74, 48, i === 1 || label === '热水总量' ? blue : ink, 650, 268, 'center')
    })
    panel(103, 744, 874, 2, 1, '#d6eaf8')
    for (const x of [379, 699]) {
      panel(x, 611, 2, 86, 1, '#e4f1fb')
      panel(x, 789, 2, 86, 1, '#e4f1fb')
    }
    text('每月用水次数', 70, 994, 36)
    text(
      (months.filter((m) => m.count === peak.count).length === 1
        ? peak.month + ' 月最多 · '
        : '单月最多 · ') +
        peak.count +
        ' 次',
      1008,
      994,
      31,
      blue,
      550,
      510,
      'right',
    )
    months.forEach((m, i) => {
      const h = Math.max(6, (104 * m.count) / Math.max(1, peak.count))
      const x = 104 + 79 * i
      panel(x - 19, 1124 - h, 38, h, 19, m.count === peak.count ? blue : '#90cdf7')
      text(String(m.month), x, 1164, 28, muted, 550, 70, 'center')
    })
    text(
      '单日最多  ·  ' +
        Number(r.peakDay.date.slice(5, 7)) +
        ' 月 ' +
        Number(r.peakDay.date.slice(8)) +
        ' 日，留下 ' +
        r.peakDay.count +
        ' 笔水迹',
      70,
      1215,
      33,
      ink,
      550,
    )
    panel(0, 1236, 1080, 300, 0, '#ffffff')
    text('扫一扫开启你的年度用水报告', 66, 1378, 42, blue, 650, 656)
    text('水汽会散，故事还长。', 68, 1441, 32, muted, 480)
    c.drawImage(qr, 890 - Math.floor(qr.width / 2), 1386 - Math.floor(qr.height / 2))
    node.toBlob((blob) => {
      if (!card.value) return
      if (blob) preview.value = URL.createObjectURL(blob)
      else failed.value = true
    }, 'image/png')
  } catch {
    failed.value = true
  }
})
</script>
<template>
  <div ref="card" class="annual-card">
    <div class="preview">
      <img
        v-if="preview"
        :src="preview"
        :alt="buddy.name + '，' + caption + '。扫一扫开启你的年度用水报告'"
        width="1080"
        height="1536"
      />
      <p v-else-if="failed" role="alert">图片生成失败，请重新打开。</p>
      <p v-else role="status">正在生成年度报告…</p>
    </div>
    <p v-if="revokeLinks" class="link-access">
      <template v-if="confirming">
        <button :disabled="revoking" @click="confirming = false">取消</button>
        <button :disabled="revoking" @click="revoke">
          {{ revoking ? '撤回中…' : '确认撤回全部私享链接' }}
        </button>
      </template>
      <template v-else>
        <span>{{ isPersonal ? '持链接者可查看摘要，不会发布到广场。' : '已公开的报告不受影响。' }}</span>
        <button :disabled="copying" @click="confirming = true">撤回私享链接</button>
      </template>
    </p>
    <p v-if="hint" class="local-hint">{{ hint }}</p>
    <input
      v-if="fallback"
      readonly
      aria-label="报告链接"
      :value="fallback"
      @click="($event.target as HTMLInputElement).select()"
    />
    <div class="poster-actions">
      <button class="outline" :disabled="copying || revoking" @click="copy">
        <Icon name="link" />{{ copying ? '生成中…' : '复制链接' }}
      </button>
      <button class="primary" :disabled="!preview" @click="download"><Icon name="download" />保存图片</button>
    </div>
  </div>
</template>
<style scoped>
.annual-card {
  text-align: center;
  --preview-height: 94dvh - 230px;
}
.annual-card:has(.link-access + .local-hint) {
  --hint-height: 26px;
}
.preview {
  display: grid;
  place-items: center;
  width: min(100%, max(190px, (var(--preview-height) - var(--hint-height, 0px)) * 1080 / 1536));
  aspect-ratio: 1080 / 1536;
  background: var(--mist);
  margin: auto;
  border-radius: 18px;
  box-shadow: 0 6px 22px #1268a519;
  outline: 1px solid var(--inkline);
}
.preview img {
  width: 100%;
  height: auto;
  border-radius: inherit;
}
.annual-card p {
  font-size: 13px;
  line-height: 1.6;
  margin: 10px 0 0;
}
.annual-card .local-hint {
  font-size: 12px;
  margin-top: 4px;
}
.link-access {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--muted);
}
.link-access span {
  text-align: left;
}
.link-access button {
  font-size: inherit;
  min-height: 36px;
  color: var(--blue);
}
.annual-card input {
  width: 100%;
  border-radius: 8px;
  border: 1px solid var(--edge);
  padding: 8px;
}
.poster-actions {
  display: flex;
  gap: 12px;
  margin-top: 16px;
}
.poster-actions button {
  flex: 1;
  padding: 0 8px;
  font-size: 15px;
}
@media (max-width: 480px), (max-height: 730px) {
  .annual-card {
    --preview-height: 96dvh - 202px;
  }
  .poster-actions {
    margin-top: 10px;
  }
}
@media (max-width: 360px) {
  .annual-card:not(:has(> p)) {
    --preview-height: 96dvh - 166px;
  }
  .poster-actions button {
    font-size: 13px;
    min-height: 42px;
    gap: 4px;
  }
}
</style>
