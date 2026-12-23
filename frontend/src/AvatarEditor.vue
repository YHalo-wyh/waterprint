<script setup lang="ts">
import { ref } from 'vue'
import Avatar from './Avatar.vue'
import { useWaterprintStore } from './stores/waterprint'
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
    <Avatar :avatar-key="store.profile.avatarKey" />
    <input ref="file" hidden type="file" accept="image/jpeg,image/png,image/webp" @change="update()" />
    <button type="button" :disabled="working" @click="file?.click()">
      {{ working ? '处理中…' : store.profile.avatarKey ? '更换头像' : '上传头像' }}
    </button>
    <button v-if="store.profile.avatarKey" type="button" :disabled="working" @click="update(true)">
      恢复默认
    </button>
  </div>
  <p class="avatar-note">头像会公开显示在校园广场。图片限 5 MB，居中裁剪。</p>
</template>
<style scoped>
.avatar-editor {
  --avatar-size: 52px;
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 16px;
}
.avatar-editor input[hidden] {
  display: none;
}
.avatar-editor button {
  color: var(--blue);
}
.sheet .avatar-note {
  font-size: 13px;
  color: var(--muted);
  margin: 8px 0 14px;
}
</style>
