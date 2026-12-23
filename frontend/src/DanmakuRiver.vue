<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue'
import Avatar from './Avatar.vue'
const props = defineProps<{
  items: { id: string; avatarKey?: string | null; text: string; nickname: string }[]
  active: boolean
  still: boolean
  wall: boolean
}>()
const emit = defineEmits<{ locate: [id: string] }>()
const paused = ref(false)
const selected = ref<string[]>([])
const short = matchMedia('(max-width:760px) and (max-height:645px)')
const narrow = matchMedia('(max-width:760px)')
const count = ref(3)
function fit() {
  count.value = short.matches ? 1 : narrow.matches ? 2 : 3
}
fit()
for (const media of [short, narrow]) media.addEventListener('change', fit)
onUnmounted(() => {
  for (const media of [short, narrow]) media.removeEventListener('change', fit)
})

const lanes = computed(() => selected.value.flatMap((id) => props.items.find((item) => item.id === id) ?? []))
function pick(excluded: string[]) {
  const pool = props.items.filter((m) => !excluded.includes(m.id))
  return pool[Math.floor(Math.random() * pool.length)]?.id
}
// Keep existing lanes moving through background refreshes. Rotate at the edge, out of view.
watch(
  [() => props.items, count],
  ([items, size]) => {
    const ids = selected.value.filter((id) => items.some((m) => m.id === id)).slice(0, size)
    while (ids.length < Math.min(size, items.length)) {
      const next = pick(ids)
      if (!next) break
      ids.push(next)
    }
    selected.value = ids
  },
  { immediate: true },
)
function rotate(i: number) {
  const next = pick(selected.value)
  if (next) selected.value[i] = next
}
</script>
<template>
  <div class="river" :class="{ paused: paused || !active, stationary: still }">
    <svg viewBox="0 0 500 216" preserveAspectRatio="none" aria-hidden="true">
      <path
        v-for="i in 13"
        :key="i"
        :d="
          'M-30 ' +
          (93 + i * 6) +
          ' Q114 ' +
          (i * 10 - 44) +
          ' 253 ' +
          (110 + i * 5) +
          ' T560 ' +
          (44 + i * 8)
        "
        fill="none"
        :opacity="0.54 - i * 0.03"
        stroke="var(--current)"
      />
    </svg>
    <template v-if="items.length">
      <div v-for="(item, k) in lanes" :key="k" class="lane">
        <div
          class="flowline"
          :style="{ '--duration': 10 + k * 2 + 's', '--lead': [-3, -7, -4][k] + 's' }"
          @animationiteration="rotate(k)"
        >
          <button
            class="wish"
            tabindex="-1"
            :aria-label="'查看' + item.nickname + '的留言'"
            @click="emit('locate', item.id)"
          >
            <Avatar :avatar-key="item.avatarKey" /><b>{{ item.nickname }}</b>
            <span>{{ item.text }}</span>
          </button>
        </div>
      </div>
      <button v-if="!still" class="freeze" :aria-pressed="paused" @click="paused = !paused">
        {{ paused ? '继续弹幕' : '暂停弹幕' }}
      </button>
    </template>
    <div v-else class="quiet">
      <img src="/art/pearl.webp" alt="" />
      <p>{{ wall ? '写下第一条期许，让它飘过这里。' : '这一年，大家都留下了怎样的水迹？' }}</p>
    </div>
  </div>
</template>
<style scoped>
.river {
  isolation: isolate;
  position: relative;
  overflow: hidden;
  display: grid;
  align-content: center;
  gap: 8px;
  height: clamp(186px, 31dvh, 300px);
  margin-top: 12px;
  padding-bottom: 22px;
  --avatar-size: 25px;
}
svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  mask-image: linear-gradient(90deg, transparent, #000 20% 80%, transparent);
}
.quiet {
  text-align: center;
  color: var(--muted);
  font-size: 15px;
}
.quiet img {
  width: min(10dvh, 90px);
  margin: 0 auto 16px;
  animation: water-float 4s ease-in-out infinite;
}
.quiet p {
  text-shadow:
    0 0 6px white,
    0 0 8px white;
}
.freeze {
  position: absolute;
  bottom: 0;
  right: 0;
  font-size: 13px;
  min-height: 32px;
  color: var(--muted);
}
.lane {
  container-type: inline-size;
  overflow: hidden;
  padding: 3px 0;
  mask-image: linear-gradient(90deg, transparent, #000 6% 94%, transparent);
}
.flowline {
  width: max-content;
  max-width: 100%;
  animation: driftBy var(--duration) linear var(--lead) infinite;
  will-change: transform;
}
.wish {
  max-width: 97%;
  min-height: 39px;
  display: flex;
  gap: 8px;
  font-size: 14px;
  font-weight: 450;
  background: var(--foam);
  border: 1px solid var(--inkline);
  padding: 5px 15px 5px 6px;
  border-radius: 28px;
  box-shadow: 0 3px 12px #3183bb12;
}
.wish:hover {
  border-color: var(--current);
}
.wish span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.flowline b {
  flex: none;
  max-width: min(6em, 26%);
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--blue);
  font-size: 13px;
}
.paused .flowline {
  animation-play-state: paused;
}
@media (hover: hover) {
  .flowline:has(.wish:hover) {
    animation-play-state: paused;
  }
}
.stationary .flowline {
  animation: none;
  margin: 0 auto;
  max-width: 94%;
}
@keyframes driftBy {
  from {
    transform: translateX(100cqw);
  }
  to {
    transform: translateX(-100%);
  }
}
@media (max-width: 760px) {
  .river {
    height: clamp(74px, 11dvh, 102px);
    min-height: 64px;
    margin: 0;
    gap: 0;
    padding: 0 57px 0 0;
    --avatar-size: 19px;
  }
  .river:not(:has(.lane)) {
    padding: 0;
  }
  .freeze {
    top: 0;
    min-width: 55px;
  }
  .lane {
    padding: 1px 0;
  }
  .wish {
    min-height: 30px;
    padding: 2px 10px 2px 3px;
    font-size: 13px;
  }
  .quiet img {
    width: 6dvh;
    margin: 0 auto 2px;
  }
  .quiet p {
    font-size: 13px;
  }
}
@media (max-height: 645px) and (max-width: 760px) {
  .river {
    min-height: 38px;
    height: 44px;
  }
  .quiet img {
    display: none;
  }
}
</style>
