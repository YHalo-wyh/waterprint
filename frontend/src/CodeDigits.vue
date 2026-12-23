<script setup lang="ts">
import { ref } from 'vue'
defineProps<{ id: string; readonly: boolean }>()
const code = defineModel<string>({ required: true })
const cursor = ref(0)
function position(e: Event) {
  const el = e.target as HTMLInputElement
  cursor.value = el.selectionStart ?? el.value.length
}
function paste(e: ClipboardEvent) {
  const value = e.clipboardData?.getData('text').replace(/\D/g, '')
  if (value?.length !== 6 || (e.target as HTMLInputElement).readOnly) return
  e.preventDefault()
  code.value = value
  cursor.value = 6
}
function update(e: Event) {
  const el = e.target as HTMLInputElement
  const digits = el.value.replace(/\D/g, '').slice(0, 6)
  if (el.value !== digits) el.value = digits
  code.value = digits
  position(e)
}
</script>
<template>
  <div class="code-digits">
    <input
      :id="id"
      :value="code"
      inputmode="numeric"
      autocomplete="one-time-code"
      required
      pattern="[0-9]{6}"
      maxlength="6"
      @paste="paste"
      :readonly="readonly"
      @input="update"
      @select="position"
      @keyup="position"
      @focus="position"
      @click="position"
    />
    <span
      v-for="n in 6"
      :key="n"
      aria-hidden="true"
      :class="{ filled: n <= code.length, current: n === Math.min(cursor + 1, code.length + 1, 6) }"
      >{{ code[n - 1] }}</span
    >
  </div>
</template>
