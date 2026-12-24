<script setup lang="ts">
import { ref } from 'vue'
import Avatar from '../shared/Avatar.vue'
import { useWaterprintStore } from '../stores/waterprint'
const store = useWaterprintStore()
const file = ref<HTMLInputElement>()
const working = ref(false)
const emit = defineEmits<{ notice: [message: string] }>()

async function update(remove = false) {
  const source = file.value?.files?.[0]
  if (working.value || (!source && !remove)) return
  const account = store.profile.id
  if (file.value) file.value.value = ''
  working.value = true
  try {
    let image: string | undefined
    if (!remove && source) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(source.type) || source.size > 5 * 1024 * 1024)
        throw new Error('请选择 5 MB 以内的 JPG、PNG 或 WebP 图片。')
      const bitmap = await createImageBitmap(source).catch(() => {
        throw new Error('无法读取这张图片。')
      })
      const side = Math.min(bitmap.width, bitmap.height)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 384
      canvas
        .getContext('2d')!
        .drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 384, 384)
      bitmap.close()
      image = canvas.toDataURL('image/webp', 0.9).split(',')[1]
    }
    if (account !== store.profile.id) return
    await store.changeAvatar(image)
    emit('notice', remove ? '已恢复默认头像。' : '头像已更新。')
  } catch (e) {
    emit('notice', (e as Error).message)
  } finally {
    working.value = false
  }
}
</script>
<template>
  <div class="avatar-editor">
    <div class="avatar-row">
      <Avatar :avatar-key="store.profile.avatarKey" />
      <div class="identity">
        <strong>{{ store.mobile }}</strong>
        <span>{{ store.campus?.school || '趣智校园账号' }}</span>
      </div>
      <div class="avatar-buttons">
        <input ref="file" hidden type="file" accept="image/jpeg,image/png,image/webp" @change="update()" />
        <button type="button" :disabled="working" @click="file?.click()">
          {{ working ? '处理中…' : store.profile.avatarKey ? '更换头像' : '上传头像' }}
        </button>
        <button v-if="store.profile.avatarKey" type="button" :disabled="working" @click="update(true)">
          恢复默认
        </button>
      </div>
    </div>
    <p class="avatar-note">头像在广场公开，限 5 MB，居中裁剪。</p>
  </div>
</template>
<style scoped>
.avatar-editor {
  --avatar-size: 56px;
  padding: 14px 16px;
  border-radius: 18px;
  background: var(--mist);
  color: var(--muted);
}
.avatar-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.identity {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.identity strong {
  display: block;
  color: var(--ink);
  font-size: 18px;
  white-space: nowrap;
}
.avatar-buttons {
  display: grid;
}
.avatar-editor input[hidden] {
  display: none;
}
.avatar-editor button {
  min-height: 32px;
  color: var(--blue);
  font-size: 14px;
}
.avatar-editor button + button {
  font-size: 13px;
  color: var(--muted);
}
.sheet .avatar-note {
  font-size: 12px;
  line-height: 1.45;
  margin: 8px 0 0;
}
@media (max-width: 400px), (max-height: 570px) {
  .avatar-editor { --avatar-size: 44px; padding: 10px; }
  .avatar-row { gap: 8px; }
  .identity strong { font-size: 15px; }
  .avatar-editor button { font-size: 13px; min-height: 28px; }
  .sheet .avatar-note { margin-top: 4px; }
}
@media (max-height: 465px) and (min-width: 460px) and (max-width: 550px) {
  .avatar-row { display: grid; grid-template-columns: auto 1fr; row-gap: 0; }
  .avatar-buttons { grid-column: 1 / -1; display: flex; justify-content: space-evenly; }
}
</style>
