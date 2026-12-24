<script setup lang="ts">
defineProps<{ progress?: number }>()
const beads = [
  [6, 49, 6],
  [17, 25, 3.8],
  [24, 35, 1.8],
  [76, 15, 6.6],
  [90, 37, 3.2],
  [84, 29, 1.7],
  [96, 55, 5.6],
  [83, 83, 3.5],
  [16, 87, 4.5],
  [4, 74, 2.4],
]
</script>
<template>
  <span class="lens" aria-hidden="true" :style="{ '--verified': progress || 0 }">
    <span class="lens-float">
      <img
        class="campus-lens"
        src="/art/campus-drop.webp"
        width="1200"
        height="1200"
        alt=""
        fetchpriority="high"
        draggable="false"
      />
      <i
        v-for="([x, y, w], i) in beads"
        :key="i"
        :style="{ left: x + '%', top: y + '%', width: w + '%', animationDelay: -i * 0.67 + 's' }"
      ></i>
      <span class="glint"></span>
    </span>
  </span>
</template>
