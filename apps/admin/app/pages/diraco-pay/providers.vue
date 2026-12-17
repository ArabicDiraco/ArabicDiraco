<script setup lang="ts">
useHead({ title: 'Diraco Pay providers' });

/** Switch payment providers (Mollie, Stripe, Wero) and their methods on or off, per mode. Needs an authenticator code. */
const { call } = useDiracoPayApi();
const { mfaOn, code, refresh } = useDiroMfa();
const providers = ref<DiroProviderStatus[]>([]);
const error = ref('');
const notice = ref('');
const busy = ref(false);

const name = (p: string) => (p === 'mollie' ? 'Mollie' : p === 'stripe' ? 'Stripe' : p === 'wero' ? 'Wero' : p);
const methodsFor = (p: string) => (p === 'wero' ? ['wero'] : p === 'stripe' ? DIRO_METHODS.filter((m) => m !== 'wero') : DIRO_METHODS);

async function load() {
  try {
    providers.value = await call<DiroProviderStatus[]>('/api/v1/diro/admin/providers');
  } catch (err) {
    error.value = payError(err);
  }
}

async function toggle(pr: DiroProviderStatus, method: string | null, enabled: boolean) {
  const what = method ?? name(pr.provider);
  if (!method && !confirm(`Switch ${what} ${pr.mode} ${enabled ? 'on' : 'off'}?`)) return;
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    providers.value = await call<DiroProviderStatus[]>('/api/v1/diro/admin/providers/switch', {
      method: 'POST', body: { provider: pr.provider, mode: pr.mode, method, enabled }, mfa: code.value.trim(),
    });
    notice.value = `${what} switched ${enabled ? 'on' : 'off'} (${pr.mode}).`;
  } catch (err) {
    error.value = payError(err);
  } finally {
    busy.value = false;
  }
}

onMounted(() => { refresh(); load(); });
</script>

<template>
  <div class="cms-page">
    <div class="cms-head"><div><h1 class="cms-title">Providers</h1><p class="cms-desc">Which payment providers and methods DIRO offers, per mode.</p></div></div>
    <PayTabs :mfa-on="mfaOn" needs-mfa />
    <label v-if="mfaOn" class="pay-code">Authenticator code for changes <input v-model="code" class="form-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456" /></label>
    <p v-if="error" class="cms-error">{{ error }}</p>
    <p v-if="notice" class="cms-success">{{ notice }}</p>

    <section v-for="pr in providers" :key="pr.provider + pr.mode" class="cms-card">
      <div class="pay-top">
        <h2 class="cms-card-title">{{ name(pr.provider) }} · {{ pr.mode }}</h2>
        <span class="cms-badge" :class="pr.configured && pr.enabled ? 'published' : 'danger'">{{ !pr.configured ? 'No keys' : pr.enabled ? 'On' : 'Off' }}</span>
      </div>
      <p v-if="pr.problem" class="cms-muted">{{ pr.problem }}</p>
      <p v-if="pr.mode === 'live' && !pr.liveApproved" class="cms-muted">Live payments are off until DIRO's live approval is set (Diro:LiveApproved).</p>
      <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="toggle(pr, null, !pr.enabled)">{{ pr.enabled ? 'Switch provider off' : 'Switch provider on' }}</button>
      <div class="pay-methods">
        <div v-for="m in methodsFor(pr.provider)" :key="m" class="pay-method">
          <span><b>{{ m }}</b> <em>{{ (pr.methods.find((x) => x.method === m)?.enabled ?? true) ? (pr.methods.some((x) => x.method === m) ? 'on' : 'on (default)') : 'off' }}</em></span>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="toggle(pr, m, !(pr.methods.find((x) => x.method === m)?.enabled ?? true))">
            {{ (pr.methods.find((x) => x.method === m)?.enabled ?? true) ? 'Turn off' : 'Turn on' }}
          </button>
        </div>
      </div>
      <p class="cms-muted pay-small">A method is only offered when the provider also reports it as active for the account.</p>
    </section>
  </div>
</template>

<style scoped>
.pay-top { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 0.5rem; }
.pay-code { display: flex; align-items: center; gap: 0.75rem; font-size: 0.875rem; font-weight: 600; margin-bottom: 1rem; }
.pay-code .form-input { max-width: 9rem; }
.pay-methods { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 0.5rem; margin-top: 0.75rem; }
.pay-method { display: flex; justify-content: space-between; align-items: center; padding: 0.4rem 0.75rem; border-radius: var(--radius-md); background: var(--bg-secondary); font-size: 0.875rem; }
.pay-method em { font-style: normal; color: var(--muted-foreground); font-size: 0.8125rem; }
.pay-small { font-size: 0.8125rem; margin-top: 0.75rem; }
</style>
