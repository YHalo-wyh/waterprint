<script setup lang="ts">
defineEmits<{ info: [] }>()
</script>
<template>
  <button
    type="button"
    class="project"
    aria-label="GitHub 项目"
    aria-haspopup="dialog"
    @click="$emit('info')"
  >
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
      <path
        d="M12 .7C5.6.7.5 5.8.5 12.2c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.25.8-.56v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.72.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.44-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.76 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56a11.5 11.5 0 0 0 7.9-10.9C23.5 5.8 18.4.7 12 .7Z"
      /></svg
    ><span>GitHub</span>
  </button>
</template>
<style>
.project {
  background: var(--foam);
  border: 1px solid var(--inkline);
  box-shadow: 0 4px 15px #1454a010;
  color: var(--ink);
  padding: 0 16px;
  border-radius: var(--pill);
  display: inline-flex;
  justify-content: center;
  align-items: center;
  font-weight: 600;
  gap: 6px;
  min-width: 40px;
  min-height: 44px;
  font-size: 15px;
}
.project:hover {
  color: var(--blue);
}
@media (max-width: 1180px) {
  .project {
    padding: 0;
    width: 42px;
    min-height: 42px;
  }
  .project span {
    display: none;
  }
}
@media (max-width: 760px) {
  .topbar .campus {
    display: inline-flex;
    font-size: 14px;
  }
  .topbar nav {
    gap: 8px;
  }
  .topbar .brand {
    font-size: 0;
    gap: 4px;
  }
}
@media (max-width: 360px) {
  .topbar nav {
    gap: 4px;
  }
  .topbar .brand span {
    font-size: 19px;
  }
  .topbar .brand img {
    width: 26px;
  }
}
</style>
