<script setup lang="ts">
/** Comes up on any page when a server wants the second step first. Afterwards the page goes on where it was. See utils/step.ts. */
const { door, fetchSession, logout } = useAuth();
const asked = stepAsked;
const trouble = ref('');

// The pass ran out, so what this page knew about it is old.
watch(asked, async (code) => {
  if (!code) return;
  trouble.value = '';
  try {
    if (!(await fetchSession())) {
      stepOver(false);
      await takeStep('SIGN_IN');
    }
  } catch (err: any) {
    trouble.value = err?.data?.error || 'That didn’t work. Try again.';
  }
});
const title = computed(() => (asked.value === 'CONFIRM' ? 'Is it still you?' : 'You were away for a while'));
const text = computed(() => (asked.value === 'CONFIRM' ? 'This can’t be undone or opens something for others, so take the second step again.' : 'Take the second step again to go on. What you typed stays.'));
async function done() {
  await fetchSession().catch(() => {});
  stepOver(true);
}
async function leave() {
  stepOver(false);
  await logout();
}
</script>

<template>
  <AppModal :open="!!asked" front size="sm" :title="title" :description="text" @close="stepOver(false)">
    <p v-if="trouble" class="cms-error" role="alert">{{ trouble }}</p>
    <DoorEnter v-else-if="asked && door?.enrolled" :door="door" @done="done" />
    <p v-else-if="asked && door">Somebody took your second step away. <button type="button" class="dialog-link" @click="leave">Sign in again</button></p>
  </AppModal>
</template>

<style scoped>
.dialog-link { text-decoration: underline; }
</style>
