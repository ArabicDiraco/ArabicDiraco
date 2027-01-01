<script setup lang="ts">
import type { NuxtError } from '#app';

/** Nothing technical: that is in the log of the server. */
const props = defineProps<{ error: NuxtError }>();
const missing = computed(() => props.error.statusCode === 404);
const text = computed(() => (missing.value ? 'There is no page here.' : props.error.statusCode === 503 ? props.error.message : 'Something went wrong. Try again.'));
useHead({ title: () => (missing.value ? 'Not found' : 'Not working') });
const again = () => (missing.value ? clearError({ redirect: '/' }) : reloadNuxtApp({ force: true }));
</script>

<template>
  <div class="oops">
    <img src="/brand/arabic-diraco-logo.svg" alt="Arabic Diraco" />
    <p role="alert">{{ text }}</p>
    <button type="button" class="btn btn-primary" @click="again">{{ missing ? 'To the dashboard' : 'Try again' }}</button>
  </div>
</template>

<style scoped>
.oops { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1.25rem; padding: 1.5rem; text-align: center; font-size: 1rem; }
.oops img { width: 140px; }
.oops p { max-width: 28rem; }
</style>
