<script setup lang="ts">
import { ref } from 'vue'
import { waterBuddy, portraits } from './buddy'
import type { Report } from './report'
import Icon from './Icon.vue'
const props = defineProps<{ report: Report; active: boolean }>()
defineEmits<{ poster: [] }>()
const current = waterBuddy(props.report)
const taps = ref(0)
</script>
<template>
  <section id="mascot" class="scene buddies" :style="{ '--pigment': current.color, '--wash': current.light }">
    <div class="spread">
      <div class="text" aria-live="polite">
        <div class="kicker">你的用水人格 · {{ current.trait }}</div>
        <h2>{{ current.name }}</h2>
        <p class="quote">{{ current.line }}</p>
        <p class="match">{{ current.reason }}</p>
        <div class="row">
          <button class="primary" @click="$emit('poster')"><Icon name="download" />保存人格卡</button>
        </div>
      </div>
      <figure :class="{ rest: !active }">
        <div class="pond">
          <button
            class="friend"
            data-stars="orbit"
            data-brightness="0"
            :aria-label="'和' + current.name + '打招呼'"
            @click="taps++"
          >
            <svg viewBox="0 0 300 300" aria-hidden="true">
              <circle
                cx="150"
                cy="150"
                r="124"
                fill="none"
                stroke="var(--pigment)"
                stroke-dasharray="1 7"
                opacity=".6"
              />
              <g v-for="i in 8" :key="i" :transform="'rotate(' + i * 45 + ' 150 150)'">
                <path
                  v-if="i % 3 === 0"
                  transform="translate(0 5)"
                  d="M150 9Q150 22 161 22Q150 22 150 34Q150 22 139 22Q150 22 150 9"
                  fill="var(--pigment)"
                />
                <circle
                  v-else-if="i !== 4"
                  cx="150"
                  cy="26"
                  :r="i % 2 ? 4 : 7"
                  fill="white"
                  stroke="var(--pigment)"
                  stroke-width=".8"
                />
              </g>
              <ellipse
                v-for="i in 3"
                :key="'r' + i"
                cx="150"
                cy="263"
                :rx="35 * i"
                :ry="5 * i"
                fill="none"
                stroke="var(--pigment)"
                opacity=".4"
              />
            </svg>
            <i v-if="taps" :key="taps" class="hello" aria-hidden="true">✦</i
            ><img :src="portraits[current.index]" :alt="current.name" />
          </button>
        </div>
      </figure>
    </div>
  </section>
</template>
<style scoped>
.buddies {
  background: radial-gradient(
    ellipse at 72% 50%,
    color-mix(in srgb, var(--wash) 52%, transparent),
    transparent 53%
  );
}
.kicker {
  font-size: 17px;
  color: var(--muted);
  margin-bottom: 16px;
  letter-spacing: 0.1em;
}
.buddies h2 {
  color: color-mix(in srgb, var(--pigment) 71%, var(--ink));
}
.text .quote {
  font: 680 clamp(20px, 2vw, 30px) / 1.5 var(--font-display);
}
.text .match {
  margin-top: 10px;
  font-size: 16px;
  color: var(--muted);
  max-width: 26em;
}
figure {
  margin: 0;
  justify-self: center;
  width: min(100%, 67dvh, 555px);
}
.pond {
  display: flex;
  align-items: center;
  justify-content: center;
}
.friend {
  display: grid;
  place-items: center;
  padding: 0;
  min-width: 0;
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 50%;
}
.friend svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.hello {
  position: absolute;
  left: 76%;
  top: 21%;
  font-size: clamp(18px, 3vw, 40px);
  color: var(--pigment);
  animation: greet 0.85s ease-out forwards;
  font-style: normal;
  pointer-events: none;
}
@keyframes greet {
  from {
    opacity: 0;
    transform: scale(0.5);
  }
  25% {
    opacity: 1;
  }
  to {
    opacity: 0;
    transform: translate(18px, -54px) scale(1.3) rotate(90deg);
  }
}
.friend img {
  width: 92%;
  aspect-ratio: 1;
  position: relative;
  filter: drop-shadow(0 14px 9px var(--inkline));
  animation:
    arrive 0.5s var(--ease) both,
    bob 4s ease-in-out 0.5s infinite;
}
.rest .friend img {
  animation-play-state: paused;
}
@keyframes arrive {
  from {
    opacity: 0;
    transform: translateY(10%) scale(0.72) rotate(-12deg);
  }
  70% {
    transform: scale(1.045) rotate(4deg);
  }
  to {
    transform: none;
  }
}
@keyframes bob {
  0%,
  100% {
    translate: 0 0;
  }
  50% {
    translate: 0 -1.5%;
  }
}
@media (max-width: 760px) {
  .buddies {
    background: radial-gradient(ellipse at 50% 66%, var(--wash), transparent 52%);
  }
  .buddies .spread {
    width: 90%;
    gap: 8px;
  }
  .kicker {
    font-size: 14px;
    margin-bottom: 8px;
  }
  .text .quote {
    font-size: 19px;
    margin-top: 12px;
  }
  .text .match {
    font-size: 14px;
    margin-inline: auto;
  }
  .friend {
    width: min(65vw, 32dvh);
  }
  .buddies h2 {
    font-size: clamp(31px, 5.5dvh, 46px);
  }
  figure {
    width: min(100%, 420px);
  }
}
@media (max-width: 760px) and (max-height: 700px) {
  .text .quote,
  .text .match,
  .kicker {
    margin-block: 4px;
  }
  .text .quote {
    font-size: 16px;
  }
  .friend {
    width: 26dvh;
  }
  .buddies .row {
    margin-top: 6px;
  }
}
</style>
