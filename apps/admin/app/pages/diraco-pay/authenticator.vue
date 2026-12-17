<script setup lang="ts">
useHead({ title: 'Diraco Pay authenticator' });

/** Changes to providers, retries and payouts need a code from an authenticator app. Set it up here. */
const { call } = useDiracoPayApi();
const { mfaOn, refresh } = useDiroMfa();
const setup = ref<{ secret: string; otpAuthUri: string } | null>(null);
const confirmCode = ref('');
const error = ref('');
const notice = ref('');
const busy = ref(false);

async function start() {
  error.value = ''; busy.value = true;
  try {
    setup.value = await call<{ secret: string; otpAuthUri: string }>('/api/v1/diro/admin/mfa/setup', { method: 'POST', body: {} });
  } catch (err) {
    error.value = payError(err);
  } finally {
    busy.value = false;
  }
}

async function confirm() {
  error.value = ''; busy.value = true;
  try {
    await call('/api/v1/diro/admin/mfa/confirm', { method: 'POST', body: { code: confirmCode.value.trim() } });
    setup.value = null;
    notice.value = 'Authenticator switched on. Changes now ask for a code from it.';
    await refresh();
  } catch (err) {
    error.value = payError(err);
  } finally {
    busy.value = false;
  }
}

onMounted(refresh);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head"><div><h1 class="cms-title">Authenticator</h1><p class="cms-desc">A code from an authenticator app protects changes to providers, retries and payouts.</p></div></div>
    <PayTabs />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>
    <section class="cms-card">
      <p v-if="mfaOn">Your authenticator is on. Each code works once.</p>
      <template v-else-if="setup">
        <p>Add this key to your authenticator app (or open the link on the phone that has the app), then type the code it shows.</p>
        <p class="pay-secret"><code>{{ setup.secret }}</code></p>
        <p><a :href="setup.otpAuthUri" class="btn btn-secondary btn-sm">Open in authenticator app</a></p>
        <form class="pay-row" @submit.prevent="confirm">
          <input v-model="confirmCode" class="form-input" required inputmode="numeric" maxlength="6" placeholder="123456" aria-label="Code" />
          <button type="submit" class="btn btn-primary" :disabled="busy">Switch on</button>
        </form>
      </template>
      <template v-else>
        <p class="cms-muted">Not set up yet.</p>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="start">Set up authenticator</button>
      </template>
    </section>
  </div>
</template>

<style scoped>
.pay-secret code { font-size: 1.05rem; letter-spacing: 0.08em; word-break: break-all; }
.pay-row { display: flex; gap: 0.75rem; margin-top: 1rem; }
.pay-row .form-input { max-width: 9rem; }
</style>
