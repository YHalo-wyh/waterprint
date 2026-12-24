<script setup lang="ts">
import { ref } from 'vue'
import Icon from '../shared/Icon.vue'
defineProps<{ direct: boolean; login?: boolean }>()
const checked = ref(false)
const emit = defineEmits<{ agree: []; cancel: [] }>()
</script>

<template>
  <form class="agreement" @submit.prevent="(login || checked) && emit('agree')">
    <p>授权水迹读取本人的<strong> 2026 年热水账单</strong>，生成年度报告。报告默认仅自己可见。</p>
    <dl>
      <dt>登录验证</dt>
      <dd>
        使用手机号，通过密码或短信验证码向趣智校园验证身份。水迹不保存密码和验证码。新手机号验证后可能注册趣智校园账号。
      </dd>
      <dt>数据授权</dt>
      <dd>
        登录会恢复已保存的报告。首次生成或主动更新时，授权查询一次账单和学校。趣智登录授权在服务器内存中最多保留
        5 分钟。
      </dd>
      <dt>隐私保护</dt>
      <dd>
        默认昵称显示手机号前三位和后四位，可在个人资料修改。完整手机号、逐笔账单和设备名仅本人可见。校名用于匹配本校广场。复制私享链接后，持链接者能查看报告摘要。发布到广场需要单独确认。
      </dd>
    </dl>
    <details>
      <summary>查看存储、公开范围与撤回方式</summary>
      <p>
        水迹在服务器保存账号、学校和账单。订单编号和校园项目编号用于去重。根据时间、金额、地点、设备、时长和水量生成统计，缺少升数时按实付金额估算。你填写的单价会保存在账号中。
      </p>
      <p>
        当前浏览器保留登录凭据与个人资料，登录凭据有效期 30
        天。使用公共设备后请在个人资料中退出登录。退出会清除本机登录信息，已同步的账单仍保存在服务器。
      </p>
      <p>
        在广场发言后，同校同学能看到你的发言、昵称和头像。新年期许会随机作为弹幕在本校广场展示。公开报告会参与本校排名，并展示签名。任何获得分享链接的人都可查看报告摘要，包括用水时段、日期、地点统计和花费等。
      </p>
      <p>
        每人可公开一份报告。再次发布会更新原卡片，保留链接、点赞和评论。在「公开报告」的「我发布的」中撤回报告，公开链接随即失效。在「新年期许」的「我的发布」中可删除自己的发言。
      </p>
    </details>
    <label v-if="!login"><input v-model="checked" type="checkbox" />我已阅读并同意本次数据授权</label>
    <div class="row">
      <button type="button" @click="emit('cancel')">{{ login ? '返回登录' : '暂不同步' }}</button>
      <button class="primary" :disabled="!login && !checked" type="submit">
        {{ login ? '同意并返回登录' : direct ? '同意并同步' : '同意并继续' }}<Icon name="next" />
      </button>
    </div>
  </form>
</template>
