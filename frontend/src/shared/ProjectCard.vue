<script setup lang="ts">
import Icon from './Icon.vue'
const configured = String(import.meta.env.VITE_GITHUB_URL || '').trim()
const repo = /^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/.test(configured)
  ? configured.replace(/\/$/, '')
  : 'https://github.com/YHalo-wyh/waterprint'
const name = repo.slice('https://github.com/'.length)
const emit = defineEmits<{ notice: [text: string] }>()
async function copy() {
  try {
    await navigator.clipboard.writeText(repo)
    emit('notice', '已复制仓库地址。')
  } catch {
    emit('notice', '请长按仓库地址复制。')
  }
}
</script>
<template>
  <div class="repo-card">
    <p>趣智校园年度报告</p>
    <div class="repo-details">
      <a :href="repo" target="_blank" rel="noopener noreferrer">{{ name }}</a>
      <button type="button" aria-label="复制仓库地址" @click="copy"><Icon name="link" /></button>
    </div>
    <a class="primary full" :href="repo" target="_blank" rel="noopener noreferrer"
      >在 GitHub 查看项目<Icon name="next"
    /></a>
    <a class="issues" :href="repo + '/issues'" target="_blank" rel="noopener noreferrer">反馈问题或建议</a>
  </div>
</template>
<style scoped>
.repo-card {
  text-align: center;
}
.repo-card p {
  margin: -10px 0 20px;
  color: var(--muted);
  font-size: 15px;
}
.repo-details {
  border-radius: 16px;
  background: var(--mist);
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px 8px 16px;
  font-size: 15px;
  font-weight: 650;
  color: var(--ink);
  margin-bottom: 20px;
}
.repo-details a {
  overflow-wrap: anywhere;
  text-align: left;
  min-width: 0;
}
.repo-details button {
  color: var(--blue);
  min-width: 38px;
}
.repo-card .primary {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 48px;
  border-radius: 24px;
  font-weight: 600;
}
.issues {
  display: flex;
  justify-content: center;
  align-items: center;
  color: var(--muted);
  font-size: 14px;
  min-height: 40px;
  margin-top: 10px;
}
.repo-details a:hover,
.issues:hover {
  color: var(--blue);
  text-decoration: underline;
}
</style>
