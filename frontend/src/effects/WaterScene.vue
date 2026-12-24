<script setup lang="ts">
import { ref, watch } from 'vue'
import MoleculeField from './MoleculeField.vue'
import WaterSurface from './WaterSurface.vue'
const waves = ref<number[]>([])
const props = defineProps<{ still: boolean; paused: boolean }>()
const emit = defineEmits<{ splash: []; drag: [x: number, y: number] }>()
const pulse = ref(0)
let anchor: number[] | null = null
const x = ref(0),
  y = ref(0),
  holding = ref(false)
function splash() {
  emit('splash')
  if (props.still) return
  waves.value = [...waves.value.slice(-4), ++pulse.value]
}
watch(
  () => props.still || props.paused,
  (paused) => {
    if (paused) waves.value = []
  },
)
function finish(event: AnimationEvent, id: number) {
  if ((event.target as HTMLElement).matches('i:last-child'))
    waves.value = waves.value.filter((wave) => wave !== id)
}
function start(e: PointerEvent) {
  if (!e.isPrimary || e.button !== 0) return
  holding.value = true
  anchor = [e.clientX, e.clientY]
  ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (!anchor || props.still) return
  x.value = Math.max(-68, Math.min(68, (e.clientX - anchor[0]) * 0.65))
  y.value = Math.max(-52, Math.min(36, (e.clientY - anchor[1]) * 0.65))
  emit('drag', x.value, y.value)
}
function end() {
  x.value = 0
  y.value = 0
  holding.value = false
  anchor = null
  emit('drag', 0, 0)
}
</script>
<template>
  <MoleculeField :still="still" :paused="paused" @burst="splash" />
  <div class="backdrop" aria-hidden="true" @click.self="splash">
    <WaterSurface :still="still || paused" :pulse="pulse" />
    <div v-for="wave in waves" :key="wave" class="spray" @animationend="finish($event, wave)">
      <i v-for="i in 3" :key="i" :style="{ '--i': i }"></i>
    </div>
  </div>
  <div class="dew-scene" data-stars="drop" data-brightness=".99">
    <button
      class="mascot"
      :class="{ holding }"
      :style="{ transform: 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + x * 0.11 + 'deg)' }"
      aria-label="拖动或轻触水滴，激起涟漪"
      @pointerdown="start"
      @pointermove="move"
      @lostpointercapture="end"
      @click="splash"
    >
      <span class="drop-reflection" aria-hidden="true"></span>
    </button>
  </div>
</template>
