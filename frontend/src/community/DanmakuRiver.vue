<script setup lang="ts">
import { computed, ref, watch, onUnmounted } from 'vue'
import Avatar from '../shared/Avatar.vue'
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
  <div class="river" :class="{ paused: !active, stationary: still || paused }">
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
          :style="{
            '--duration': 14 + k * 2 + item.text.length * 0.15 + 's',
            '--lead': [-5, -10, -4][k] + 's',
          }"
          @animationiteration="rotate(k)"
        >
          <button
            class="wish"
            :tabindex="still || paused ? 0 : -1"
            :aria-label="item.nickname + '：' + item.text"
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
  min-height: clamp(186px, 28dvh, 300px);
  border-radius: 24px;
  background: linear-gradient(125deg, var(--sky), var(--foam) 56%, var(--mist));
  padding: 16px 0 38px;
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
  bottom: 4px;
  right: 14px;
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
  animation: driftBy var(--duration) linear var(--lead) infinite;
  will-change: transform;
}
.wish {
  min-height: 39px;
  display: flex;
  gap: 8px;
  font-size: 14px;
  font-family: var(--font-user);
  font-weight: 400;
  background: var(--foam);
  border: 1px solid var(--inkline);
  padding: 5px 15px 5px 6px;
  border-radius: 28px;
  box-shadow: 0 3px 12px #3183bb12;
}
.wish:hover {
  border-color: var(--current);
}
.wish > * {
  flex: none;
}
.flowline b {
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
.stationary .lane {
  mask-image: none;
}
.stationary .wish {
  max-width: 100%;
  white-space: normal;
  flex-wrap: wrap;
  height: auto;
  padding: 8px 14px;
  border-radius: 18px;
}
.stationary .wish :is(span, b) {
  max-width: 100%;
  overflow-wrap: anywhere;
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
    min-height: 114px;
    margin: 0;
    gap: 0;
    padding: 8px 0 38px;
    --avatar-size: 19px;
  }
  .river:not(:has(.lane)) {
    padding: 0;
  }
  .freeze {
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
    min-height: 76px;
  }
  .quiet img {
    display: none;
  }
}
</style>
