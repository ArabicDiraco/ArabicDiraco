<script setup lang="ts">
/** The Diraco Pay section's tabs (DIRO operations, Live Chat, website texts) and the authenticator reminder. */
const props = defineProps<{ mfaOn?: boolean | null; needsMfa?: boolean }>();
const tabs = [
  { to: '/diraco-pay', label: 'Overview', exact: true },
  { to: '/diraco-pay/providers', label: 'Providers' },
  { to: '/diraco-pay/payments', label: 'Payments' },
  { to: '/diraco-pay/operations', label: 'Disputes and events' },
  { to: '/diraco-pay/keys', label: 'API usage and audit' },
  { to: '/diraco-pay/ledger', label: 'Ledger' },
  { to: '/diraco-pay/live-chat', label: 'Live chat' },
  { to: '/diraco-pay/texts', label: 'Website texts' },
  { to: '/diraco-pay/authenticator', label: 'Authenticator' },
];
const route = useRoute();
const active = (t: { to: string; exact?: boolean }) => (t.exact ? route.path === t.to : route.path.startsWith(t.to));
</script>

<template>
  <nav class="cms-tabs pay-tabs" aria-label="Diraco Pay">
    <NuxtLink v-for="t in tabs" :key="t.to" :to="t.to" class="cms-tab" :class="{ active: active(t) }">{{ t.label }}</NuxtLink>
  </nav>
  <p v-if="props.needsMfa && props.mfaOn === false" class="cms-warning">
    <span>Switch on your authenticator under <NuxtLink to="/diraco-pay/authenticator">Authenticator</NuxtLink>: changes here need a code from it.</span>
  </p>
</template>

<style scoped>
.pay-tabs { margin: 0 0 1.25rem; }
.cms-warning { margin: 0 0 1rem; }
</style>
