<script setup lang="ts">
import { ref } from 'vue'
defineProps<{ busy: boolean }>()
const password = defineModel<string>({ required: true })
const visible = ref(false)
</script>
<template>
  <label for="password">趣智校园密码</label>
  <div class="password-line">
    <input
      id="password"
      v-model="password"
      :readonly="busy"
      :type="visible ? 'text' : 'password'"
      required
      maxlength="128"
      placeholder="输入密码"
      autocomplete="current-password"
    />
    <button
      type="button"
      :aria-label="visible ? '隐藏密码' : '显示密码'"
      :aria-pressed="visible"
      @click="visible = !visible"
    >
      <svg
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        aria-hidden="true"
      >
        <path d="M2 12 Q12 -3 22 12 Q12 27 2 12Z" />
        <circle cx="12" cy="12" r="3" />
        <path v-if="!visible" d="M3 3L21 21" />
      </svg>
    </button>
  </div>
</template>
