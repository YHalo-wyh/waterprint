<script setup lang="ts">
import { computed, onMounted, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useWaterprintStore, type UsageRecord } from '../stores/waterprint'
import { REPORT_YEAR } from '../report/annual'
import Icon from '../shared/Icon.vue'
import PasswordField from './PasswordField.vue'
import CodeDigits from './CodeDigits.vue'

const props = defineProps<{ consent: boolean; auto: boolean }>()
const emit = defineEmits<{ synced: [rows: UsageRecord[], invalid: number, price?: number] }>()
const store = useWaterprintStore()
const syncLabel = '同步 ' + REPORT_YEAR + ' 年账单'
const method = ref<'sms' | 'password'>('sms')
const password = ref('')
const sms = ref('')
const pending = ref<'send' | 'sync'>()
const message = ref('')
const now = ref(Date.now())
const remaining = computed(() => Math.max(0, Math.ceil((store.campusRetryAt - now.value) / 1000)))
const authorized = computed(() => store.importUntil > now.value)
const ready = computed(() =>
  method.value === 'password' ? !!password.value.trim() : authorized.value || /^\d{6}$/.test(sms.value),
)
onMounted(() => {
  if (props.auto && authorized.value) sync()
})
watch(sms, (value) => {
  if (value.length === 6 && method.value === 'sms' && !authorized.value) sync()
})
const tick = window.setInterval(() => (now.value = Date.now()), 1000)
const abort = new AbortController()
onBeforeUnmount(() => {
  clearInterval(tick)
  abort.abort()
  sms.value = ''
  password.value = ''
})
watch(method, () => {
  message.value = ''
  sms.value = ''
  password.value = ''
})

async function sendCode() {
  if (!props.consent || pending.value || remaining.value) return
  pending.value = 'send'
  message.value = ''
  sms.value = ''
  password.value = ''
  try {
    await store.requestCampusCode(props.consent, abort.signal)
    message.value = '短信已发送，请填写趣智校园发来的 6 位验证码。'
  } catch (err) {
    message.value = (err as Error).message
  } finally {
    pending.value = undefined
    if (!abort.signal.aborted) nextTick(() => document.getElementById('campus-otp')?.focus())
  }
}

async function sync() {
  if (!props.consent || pending.value || !ready.value) return
  pending.value = 'sync'
  message.value = ''
  try {
    const auth =
      method.value === 'password'
        ? { password: password.value }
        : authorized.value
          ? { useLogin: true as const }
          : { smsCode: sms.value }
    sms.value = ''
    password.value = ''
    if (abort.signal.aborted) return
    const result = await store.syncQzxy(auth, props.consent, abort.signal)
    if (abort.signal.aborted || !result) return
    emit('synced', result.rows, result.invalid, store.campus?.price ?? undefined)
  } catch (err) {
    if (!abort.signal.aborted) message.value = (err as Error).message
  } finally {
    pending.value = undefined
  }
}
</script>

<template>
  <form class="campus-sync" @submit.prevent="sync" :aria-busy="!!pending">
    <div v-if="pending === 'sync'" class="sync-progress" role="status">
      <img src="/art/waterprint.svg" alt="" width="52" height="56" />
      <p>正在读取学校和 2026 年账单…</p>
    </div>
    <template v-else>
      <div class="tabs" role="group" aria-label="授权方式">
        <button type="button" :aria-pressed="method === 'sms'" :disabled="!!pending" @click="method = 'sms'">
          {{ authorized ? '本次登录' : '短信授权' }}
        </button>
        <button
          v-if="!authorized"
          type="button"
          :aria-pressed="method === 'password'"
          :disabled="!!pending"
          @click="method = 'password'"
        >
          密码
        </button>
      </div>
      <template v-if="method === 'sms'">
        <p v-if="authorized">已验证 {{ store.mobile }}</p>
        <template v-else>
          <p>{{ store.mobile }} · 验证后自动同步</p>
          <div class="sms-line">
            <label for="campus-otp">短信验证码</label>
            <button type="button" :disabled="!!pending || remaining > 0" @click="sendCode">
              {{ remaining ? remaining + ' 秒后重发' : pending === 'send' ? '发送中…' : '发送趣智短信' }}
            </button>
          </div>
          <CodeDigits id="campus-otp" v-model="sms" :readonly="!!pending" />
        </template>
      </template>
      <template v-else-if="method === 'password'"
        ><p>{{ store.mobile }}</p>
        <PasswordField v-model="password" :busy="!!pending"
      /></template>
      <p v-if="message" role="status">{{ message }}</p>
      <button
        v-if="authorized || method !== 'sms' || ready"
        type="submit"
        class="primary full"
        :disabled="!!pending || !ready"
      >
        <Icon name="sync" />{{ syncLabel }}
      </button>
    </template>
  </form>
</template>
