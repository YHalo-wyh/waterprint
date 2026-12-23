<script setup lang="ts">
defineProps<{ avatarKey?: string | null }>()
</script>
<template>
  <img
    class="water-avatar"
    width="32"
    height="32"
    alt=""
    :src="avatarKey ? '/api/auth/avatar/' + encodeURIComponent(avatarKey) : '/art/pearl.webp'"
  />
</template>
<style>
.water-avatar {
  width: var(--avatar-size, 32px);
  height: var(--avatar-size, 32px);
  border-radius: 50%;
  flex: none;
  object-fit: cover;
  background: var(--sky);
}
.rank-user {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
