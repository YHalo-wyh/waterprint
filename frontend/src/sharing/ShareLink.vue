<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { networkScope, shareLink, shareOrigins } from './shareUrl'
import { reportTitle } from '../report/annual'
import Icon from '../shared/Icon.vue'
const props = defineProps<{ id?: string }>()
const emit = defineEmits<{ notice: [message: string] }>()
const origins = shareOrigins()
const origin = ref(origins[0])
const link = computed(() => {
  try {
    return shareLink(origin.value, props.id)
  } catch {
    return ''
  }
})
const image = ref('')
const download = ref('')
const error = ref(false)
const address = ref<HTMLInputElement>()
const native = typeof navigator.share === 'function'
watch(
  link,
  async (url, _previous, onCleanup) => {
    let canceled = false
    onCleanup(() => {
      canceled = true
    })
    image.value = ''
    download.value = ''
    error.value = false
    if (!url) return
    try {
      const { default: QRCode } = await import('qrcode')
      const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()
      const qr = await QRCode.toCanvas(url, {
        errorCorrectionLevel: 'Q',
        margin: 4,
        scale: 18,
        color: { dark: ink, light: '#ffffff' },
      })
      if (canceled) return
      image.value = qr.toDataURL()
      download.value = image.value
      const badge = new Image()
      badge.src = '/art/waterprint.svg'
      await Promise.allSettled([badge.decode(), document.fonts.ready])
      if (!canceled) download.value = shareCard(qr, badge, !!props.id)
    } catch {
      if (!canceled) error.value = true
    }
  },
  { immediate: true },
)
function shareCard(qr: HTMLCanvasElement, badge: HTMLImageElement, published: boolean) {
  const paper = document.createElement('canvas')
  paper.width = 1080
  paper.height = 1350
  const c = paper.getContext('2d')!
  const style = getComputedStyle(document.documentElement)
  const token = (name: string) => style.getPropertyValue('--' + name).trim()
  const bg = c.createLinearGradient(0, 0, 960, 1320)
  bg.addColorStop(0, token('sky'))
  bg.addColorStop(0.48, token('white'))
  bg.addColorStop(1, token('ice'))
  c.fillStyle = bg
  c.fillRect(0, 0, paper.width, paper.height)
  for (let i = 0; i < 15; i++) {
    c.beginPath()
    c.moveTo(-10, 1160 + i * 14)
    c.bezierCurveTo(330, 1040 + i * 18, 630, 1380 + i * 9, 1090, 1100 + i * 15)
    c.strokeStyle = token(i % 3 ? 'glint' : 'current')
    c.lineWidth = 2.5
    c.stroke()
  }
  if (badge.naturalWidth) c.drawImage(badge, 78, 66, 56, 61)
  c.fillStyle = token('ink')
  c.font = '600 40px ' + token('font-body')
  c.fillText('水迹 Waterprint', 155, 111)
  c.textAlign = 'right'
  c.fillText('2026', 1000, 111)
  c.textAlign = 'center'
  c.font = '680 68px ' + token('font-display')
  c.fillText(reportTitle, 540, 290, 930)
  c.fillStyle = token('white')
  c.beginPath()
  c.roundRect(186, 350, 708, 708, 50)
  c.fill()
  c.imageSmoothingEnabled = false
  c.drawImage(qr, 210, 374, 660, 660)
  c.fillStyle = token('blue')
  c.font = '600 36px ' + token('font-body')
  c.fillText(published ? '扫码查看校园热水报告' : '扫码查看示例报告', 540, 1116)
  return paper.toDataURL()
}
function select() {
  address.value?.focus()
  address.value?.select()
}
async function copy() {
  try {
    await navigator.clipboard.writeText(link.value)
    emit('notice', '分享链接已复制')
  } catch {
    select()
    let copied = false
    try {
      copied = document.execCommand('copy')
    } catch {
      /* Manual selection is still available. */
    }
    emit('notice', copied ? '分享链接已复制' : '链接已选中，可手动复制')
  }
}
async function send() {
  try {
    await navigator.share({
      title: reportTitle + ' · 水迹' + (props.id ? '' : ' 示例报告'),
      url: link.value,
    })
  } catch (e) {
    if ((e as Error).name !== 'AbortError') emit('notice', '无法调用系统分享，请复制链接')
  }
}
</script>
<template>
  <div v-if="link" class="link-sheet">
    <div class="code">
      <img
        v-if="image"
        :src="image"
        width="216"
        height="216"
        :alt="id ? '公开报告二维码' : '示例报告二维码'"
      />
      <span v-else role="status">{{ error ? '二维码生成失败，可复制链接' : '正在生成二维码…' }}</span>
    </div>
    <strong>水迹 · 2026 {{ id ? '公开报告' : '示例报告' }}</strong>
    <p>{{ id ? '仅分享报告摘要。' : '' }}{{ networkScope(origin) }}</p>
    <select v-if="origins.length > 1" v-model="origin" aria-label="选择局域网地址">
      <option v-for="o in origins" :key="o" :value="o">{{ o }}</option>
    </select>
    <input ref="address" readonly :value="link" aria-label="分享链接" @click="select" />
    <div class="row">
      <button class="primary" @click="copy"><Icon name="link" />复制链接</button>
      <a
        v-if="image"
        class="outline"
        :href="download"
        :download="'水迹-2026-' + (id ? '报告' : '示例') + '二维码.png'"
        ><Icon name="download" />保存二维码</a
      >
    </div>
    <button v-if="native" class="full" @click="send">系统分享</button>
  </div>
  <p v-else role="alert">分享地址无效，请检查站点配置。</p>
</template>
<style scoped>
.link-sheet {
  text-align: center;
  display: grid;
  gap: var(--space-sm);
  justify-items: center;
  grid-template-columns: minmax(0, 1fr);
}
.link-sheet .code {
  display: grid;
  place-items: center;
  width: min(100%, 27dvh, 224px);
  aspect-ratio: 1;
  background: var(--white);
  border-radius: var(--space-sm);
  box-shadow: var(--cast);
  overflow: hidden;
}
.code img {
  width: 100%;
  height: auto;
}
.link-sheet strong {
  font: 600 18px var(--font-body);
  color: var(--blue);
}
.link-sheet p {
  margin: 0;
  font-size: 14px;
  color: var(--muted);
}
.link-sheet :is(input, select) {
  width: 100%;
  height: 44px;
  border: 1px solid var(--inkline);
  border-radius: 12px;
  padding: 0 var(--space-sm);
  font: 500 14px var(--font-body);
  color: var(--ink);
  background: var(--mist);
}
.link-sheet .row {
  justify-content: center;
  width: 100%;
}
.link-sheet .row > * {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: var(--space-2xs);
  padding-inline: var(--space-sm);
  flex: 1;
  min-height: 46px;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}
@media (max-width: 375px) {
  .link-sheet .row > * {
    padding-inline: var(--space-xs);
    font-size: 13px;
  }
  .link-sheet .row {
    gap: var(--space-2xs);
  }
}
@media (max-height: 660px) {
  .link-sheet {
    gap: var(--space-xs);
  }
  .link-sheet .code {
    width: min(100%, 26dvh);
  }
  .link-sheet p {
    font-size: 13px;
  }
}
</style>
