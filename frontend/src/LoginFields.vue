<script setup lang="ts">
import CodeDigits from './CodeDigits.vue'
import PasswordField from './PasswordField.vue'
defineProps<{ busy: boolean; phoneValid: boolean; sending: boolean; cooldown: number; hint: string }>()
defineEmits<{ send: []; login: []; policy: [] }>()
const consent = defineModel<boolean>('consent', { required: true })
const phone = defineModel<string>('phone', { required: true })
const code = defineModel<string>('code', { required: true })
const password = defineModel<string>('password', { required: true })
const passwordMode = defineModel<boolean>('passwordMode', { required: true })
</script>
<template>
  <form class="login-fields" @submit.prevent="$emit('login')">
    <div class="login-modes" role="group" aria-label="登录方式">
      <button type="button" :disabled="busy" :aria-pressed="!passwordMode" @click="passwordMode = false">
        短信登录
      </button>
      <button type="button" :disabled="busy" :aria-pressed="passwordMode" @click="passwordMode = true">
        密码登录
      </button>
    </div>
    <label for="mobile">手机号</label>
    <div class="phone-line">
      <span>+86</span>
      <input
        id="mobile"
        v-model.trim="phone"
        :autocomplete="passwordMode ? 'username' : 'tel-national'"
        placeholder="11 位手机号"
        inputmode="tel"
        type="tel"
        maxlength="11"
        :readonly="busy"
        required
        pattern="1[3-9][0-9]{9}"
      />
    </div>
    <template v-if="passwordMode">
      <PasswordField v-model="password" :busy="busy" />
    </template>
    <template v-else>
      <div class="sms-line">
        <label for="otp">短信验证码</label>
        <button
          type="button"
          :disabled="!consent || busy || !phoneValid || cooldown > 0"
          @click="$emit('send')"
        >
          <span>{{ sending ? '发送中…' : cooldown ? cooldown + ' 秒后重发' : '获取验证码' }}</span>
        </button>
      </div>
      <CodeDigits id="otp" v-model="code" :readonly="busy || !consent" />
    </template>
    <div class="consent-check">
      <label for="login-agreement"
        ><input
          id="login-agreement"
          v-model="consent"
          type="checkbox"
          :disabled="busy"
          required
        />我已阅读并同意</label
      >
      <button type="button" class="policy-link" @click="$emit('policy')" :disabled="busy">
        《数据授权与隐私保护协议》
      </button>
    </div>
    <p class="login-policy">
      登录后恢复已有报告。首次生成或主动更新时，读取一次学校和 2026 年热水账单。报告默认仅自己可见。
    </p>
    <button
      v-if="passwordMode"
      type="submit"
      class="primary full"
      :disabled="busy || !consent || !phoneValid || !password.trim()"
    >
      {{ busy ? '登录中…' : '授权登录' }}
    </button>
    <p class="verification" :class="{ 'has-hint': hint }" role="status">
      {{
        busy && !sending
          ? '正在验证…'
          : hint ||
            (passwordMode
              ? '水迹不保存密码。'
              : consent
                ? '填完 6 位验证码即可登录。'
                : '同意后可获取验证码。新号码可能注册趣智校园账号。')
      }}
    </p>
  </form>
</template>
