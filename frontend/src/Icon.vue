<script setup lang="ts">
const paths = {
  play: 'M7 4.5v15l12-7.5Z',
  pause: 'M8 5v14M16 5v14',
  volume: 'M3 9h4l5-5v16l-5-5H3ZM16 9a4 4 0 0 1 0 6M18.5 5.5a9 9 0 0 1 0 13',
  mute: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m-6 0 6-6',
  next: 'M5 12h14m-6-6 6 6-6 6',
  prev: 'M19 12H5m6-6-6 6 6 6',
  down: 'M5 9l7 7 7-7',
  close: 'M6 6l12 12M18 6 6 18',
  upload: 'M4 15v5h16v-5M12 4v12m-5-7 5-5 5 5',
  download: 'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
  person: 'M8 8a4 4 0 1 1 8 0 4 4 0 1 1-8 0ZM4 21a8 7 0 0 1 16 0',
  menu: 'M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12',
  sync: 'M20 10a8 8 0 0 0-14-4l-2 3m0-5v5h5m-5 5a8 8 0 0 0 14 4l2-3m0 5v-5h-5',
  heart: 'M12 20S3 14.6 3 8.5a4.7 4.7 0 0 1 9-1 4.7 4.7 0 0 1 9 1C21 14.6 12 20 12 20Z',
  receipt: 'M5 3h14v18l-3-2-4 2-4-2-3 2ZM9 8h6m-6 5h4',
  loop: 'M3 11a9 9 0 1 0 3-6L3 8m0-5v5h5',
  link: 'M10 14l4-4m-2-2 3-3a4 4 0 0 1 6 6l-3 3m-6 2-3 3a4 4 0 0 1-6-6l3-3',
  map: 'M12 22c-4-5-8-9-8-13a8 8 0 0 1 16 0c0 4-4 8-8 13ZM9 9a3 3 0 1 1 6 0 3 3 0 0 1-6 0Z',
  shine: 'M12 0Q12 12 23 12Q12 12 12 24Q12 12 1 12Q12 12 12 0Z',
}
defineProps<{ name: keyof typeof paths }>()
</script>
<template>
  <svg
    class="icon"
    aria-hidden="true"
    viewBox="0 0 24 24"
    :fill="name === 'shine' ? 'currentColor' : 'none'"
    stroke="currentColor"
    stroke-width="1.9"
    stroke-linejoin="round"
    stroke-linecap="round"
  >
    <path :d="paths[name]" />
  </svg>
</template>
