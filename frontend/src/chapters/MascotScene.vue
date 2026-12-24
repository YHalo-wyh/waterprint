<script setup lang="ts">
import { ref, watch } from 'vue'
import { waterBuddy, portraits } from '../report/buddy'
import type { Report } from '../report/annual'
const props = defineProps<{ report: Report; active: boolean; still: boolean }>()
const current = waterBuddy(props.report)
const orbiting = ref(false)
const greetings = ref<number[]>([])
let serial = 0

function greet() {
  if (!props.active || props.still || greetings.value.length >= 12) return
  orbiting.value = true
  greetings.value.push(++serial)
}
function finish(id: number) {
  greetings.value = greetings.value.filter((key) => key !== id)
}
watch(
  () => props.active && !props.still,
  (running) => {
    if (!running) {
      greetings.value = []
      orbiting.value = false
    }
  },
)
</script>
<template>
  <section id="mascot" class="scene buddies" :style="{ '--pigment': current.color, '--wash': current.light }">
    <div class="spread">
      <div class="text" aria-live="polite">
        <div class="kicker">你的用水人格 · {{ current.trait }}</div>
        <h2>{{ current.name }}</h2>
        <p class="quote">{{ current.line }}</p>
        <p class="match">{{ current.reason }}</p>
      </div>
      <figure :class="{ rest: !active }">
        <div class="pond">
          <button
            class="friend"
            data-stars="orbit"
            data-brightness="0"
            :aria-label="'和' + current.name + '打招呼'"
            @click="greet"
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
            <img :src="portraits[current.index]" :alt="current.name" />
            <svg class="sparkles" viewBox="0 0 300 300" aria-hidden="true">
              <g v-if="orbiting" class="companion">
                <path d="M150 2Q151 9 157 10Q151 11 150 18Q149 11 143 10Q149 9 150 2" />
                <circle cx="134" cy="11" r="2.4" opacity=".68" />
                <circle cx="123" cy="13" r="1.4" opacity=".4" />
              </g>
              <g
                v-for="id in greetings"
                :key="id"
                :transform="'rotate(' + ((id * 137.5 - 113) % 360) + ' 150 150)'"
              >
                <g class="hello" @animationend="finish(id)">
                  <path d="M150 6Q151 16 160 17Q151 18 150 28Q149 18 140 17Q149 16 150 6" />
                  <circle cx="126" cy="23" r="3.2" />
                  <circle cx="109" cy="21" r="2" />
                  <circle cx="91" cy="37" r="1.3" />
                </g>
              </g>
            </svg>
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
.sparkles {
  fill: var(--pigment);
  pointer-events: none;
}
.companion,
.hello {
  transform-origin: 150px 150px;
}
.companion {
  animation:
    orbit 14s linear infinite,
    light 0.45s ease-out both;
}
@keyframes orbit {
  to {
    transform: rotate(360deg);
  }
}
@keyframes light {
  from {
    opacity: 0;
  }
}
.hello {
  animation: greet 1.8s cubic-bezier(0.24, 0.58, 0.48, 1) both;
}
@keyframes greet {
  0% {
    opacity: 0;
    transform: rotate(0);
  }
  16%,
  54% {
    opacity: 0.95;
  }
  100% {
    opacity: 0;
    transform: rotate(115deg);
  }
}
.friend img {
  width: 92%;
  aspect-ratio: 1;
  position: relative;
  filter: drop-shadow(0 14px 9px var(--inkline));
  animation: bob 4.6s ease-in-out infinite;
  transition: filter 0.35s ease;
}
.friend:focus-visible img,
.friend:active img {
  filter: drop-shadow(0 10px 14px color-mix(in srgb, var(--pigment) 30%, transparent));
}
.rest .friend img {
  animation-play-state: paused;
}
@keyframes bob {
  0%,
  100% {
    translate: 0 0;
  }
  50% {
    translate: 0 -1.8%;
    rotate: 1.5deg;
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
}
</style>
