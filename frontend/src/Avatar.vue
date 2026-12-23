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
.account {
  --avatar-size: 28px;
}
.account:has(.water-avatar) {
  padding-left: 8px;
}
.rank-user {
  display: flex;
  align-items: center;
  gap: 8px;
}
@media (max-width: 760px) {
  .account:has(.water-avatar) {
    padding: 0;
  }
}
</style>
