<script setup lang="ts">
import { Check, Copy } from 'lucide-vue-next';

/** The keys of one supplier, and what else can be set for it. The site tries new keys at the supplier before it saves them. */
const props = defineProps<{ account: SupplierAccount | null }>();
const emit = defineEmits<{ close: []; saved: [state: SupplierState, done: string] }>();
const { problem } = useTelebey();

const keys = ref<Record<string, string>>({});
const live = ref(false);
const low = ref<number | ''>(0);
const counts = ref('');
const saving = ref(false);
const trouble = ref('');
const copied = ref(false);
const leaving = ref(false);

const countsOf = (a: SupplierAccount) => (a.counter?.unit && !a.counter.learned ? `${a.counter.unit} ${a.counter.countsLeft ? 'left' : 'used'}` : '');
const COUNTS = ['MB', 'GB', 'KB', 'B'].flatMap((unit) => ['used', 'left'].map((what) => ({ value: `${unit} ${what}`, label: `${unit === 'B' ? 'Bytes' : unit} that ${what === 'left' ? 'are left' : 'were used'}` })));

// Not on every refresh of the page behind it, because then somebody loses what they typed.
watch(() => props.account?.id, () => {
  const a = props.account;
  if (!a) return;
  keys.value = Object.fromEntries(a.fields.map((f) => [f.name, f.value]));
  live.value = a.live;
  low.value = a.lowCents / 100;
  counts.value = countsOf(a);
  trouble.value = '';
  copied.value = leaving.value = false;
}, { immediate: true });

/** The first time only what is needed to begin. */
const fields = computed(() => props.account?.fields.filter((f) => props.account!.connected || !f.optional) ?? []);
const otherAccount = computed(() => !!props.account?.connected && live.value !== props.account.live);
/** Something of it is saved here, so there is something to take away. */
const savedHere = computed(() => !!props.account?.fields.some((f) => f.filled && !f.onServer));

async function send(method: 'PUT' | 'DELETE', body: Record<string, unknown> | undefined, done: string) {
  const a = props.account!;
  saving.value = true;
  trouble.value = '';
  try {
    emit('saved', await $fetch<SupplierState>(`/api/telebey/supplier/${a.id}`, { method, body }), done);
  } catch (e) {
    trouble.value = problem(e);
  } finally {
    saving.value = false;
  }
}
async function save() {
  const a = props.account!;
  const typed = Object.fromEntries(a.fields.filter((f) => !f.onServer && keys.value[f.name]?.trim() && keys.value[f.name] !== f.value).map((f) => [f.name, keys.value[f.name]]));
  const [unit = '', what] = counts.value.split(' ');
  const cents = Math.round(Number(low.value || 0) * 100);
  const body = {
    ...(Object.keys(typed).length ? { keys: typed } : {}),
    ...(live.value !== a.live ? { live: live.value } : {}),
    ...(a.connected ? {} : { on: true }),
    ...(a.tellsMoney && cents !== a.lowCents ? { lowCents: cents } : {}),
    ...(a.counter && counts.value !== countsOf(a) ? { unit, countsLeft: what === 'left' } : {}),
  };
  if (!Object.keys(body).length) return emit('close');
  await send('PUT', body, a.connected ? `${a.label} is saved.` : `${a.label} is connected. Telebey reads its packages now, and finds the right one for every plan.`);
}
async function copy() {
  copied.value = await navigator.clipboard.writeText(props.account!.reports.url).then(() => true, () => false);
}
</script>

<template>
  <AppModal :open="!!account" size="lg" :title="account ? (account.connected ? `Settings for ${account.label}` : `Connect ${account.label}`) : ''" :busy="saving" @close="emit('close')">
    <form v-if="account" id="supplier-form" class="cms-form" autocomplete="off" @submit.prevent="save">
      <fieldset class="w-full" :disabled="account.liveOnServer">
        <legend class="cms-label">Which account</legend>
        <label class="pick"><input v-model="live" type="radio" name="live" :value="false" /><span><strong>Test account</strong><br />To try everything. Nothing is charged, and its eSIMs aren’t for customers.</span></label>
        <label class="pick"><input v-model="live" type="radio" name="live" :value="true" /><span><strong>Live account</strong><br />Real eSIMs for customers, paid with your money at {{ account.label }}.</span></label>
        <span v-if="account.liveOnServer" class="cms-hint">This is set on the server.</span>
        <div v-if="otherAccount" class="cms-warning">Your {{ live ? 'live' : 'test' }} account has other keys, so fill those in as well. What belongs to the {{ live ? 'test' : 'live' }} account is put aside until you switch back.</div>
      </fieldset>

      <label v-for="f in fields" :key="f.name" class="cms-field w-half">
        <span class="cms-label">{{ f.label }}<span v-if="f.optional" class="cms-muted">(not needed to begin)</span></span>
        <input
          v-model="keys[f.name]" class="form-input" :type="f.secret ? 'password' : 'text'" :name="f.name" autocomplete="new-password" autocapitalize="off" spellcheck="false" maxlength="1000"
          :disabled="f.onServer" :required="!f.optional && !f.filled && !f.onServer" :placeholder="f.onServer ? 'Set on the server' : f.secret && f.filled ? 'Saved. Leave it empty to keep it.' : ''"
        />
        <span v-if="f.hint" class="cms-hint">{{ f.hint }}</span>
      </label>

      <div v-if="account.connected" class="cms-field w-full">
        <span id="reports-label" class="cms-label">Address for reports</span>
        <p v-if="account.reports.byItself">{{ account.reports.reachable ? `Telebey gives it to ${account.label} by itself.` : `Telebey gives it to ${account.label} by itself, once the site has its own address with https.` }}</p>
        <template v-else>
          <div class="copy">
            <input class="form-input" readonly :value="account.reports.url" aria-labelledby="reports-label" @focus="($event.target as HTMLInputElement).select()" />
            <button type="button" class="btn btn-secondary" @click="copy"><component :is="copied ? Check : Copy" :size="15" /> {{ copied ? 'Copied' : 'Copy' }}</button>
          </div>
          <span class="cms-hint">Give this to your contact at {{ account.label }}. They give you a secret, and you fill that in above. Then you hear at once when an eSIM is installed, starts, or is almost used up. Without it, every line is still checked now and then.</span>
          <span v-if="!account.reports.reachable" class="cms-hint">Wait with this until the site has its own address with https.</span>
        </template>
      </div>

      <label v-if="account.connected && account.tellsMoney" class="cms-field w-half">
        <span class="cms-label">Warn me when the wallet is below, in dollars</span>
        <input v-model.number="low" type="number" min="0" max="100000" step="any" class="form-input" />
      </label>
      <label v-if="account.connected && account.counter" class="cms-field w-half">
        <span class="cms-label">What {{ account.label }}’s data counter counts</span>
        <select v-model="counts" class="form-input">
          <option value="">Telebey finds it out{{ account.counter.learned ? `: ${COUNTS.find((c) => c.value === `${account!.counter!.unit} ${account!.counter!.countsLeft ? 'left' : 'used'}`)?.label ?? account.counter.unit}` : '' }}</option>
          <option v-for="c in COUNTS" :key="c.value" :value="c.value">{{ c.label }}</option>
        </select>
        <span class="cms-hint">Its documents don’t say. Telebey sees it on the first eSIM that is used, so only choose one when your contact told you.</span>
      </label>
    </form>
    <template #footer>
      <span v-if="trouble" class="cms-field-error" role="alert">{{ trouble }}</span>
      <button v-if="savedHere && !account?.lines && !account?.fixed" type="button" class="btn btn-secondary away" :disabled="saving" @click="leaving = true">Remove the keys</button>
      <button type="button" class="btn btn-secondary" :disabled="saving" @click="emit('close')">Cancel</button>
      <button type="submit" form="supplier-form" class="btn btn-primary" :disabled="saving">{{ saving ? `Asking ${account?.label}…` : account?.connected ? 'Save' : 'Try the keys and connect' }}</button>
    </template>
  </AppModal>
  <ConfirmDialog
    :is-open="leaving && !!account"
    danger
    :title="`Remove the keys of ${account?.label}?`"
    message="Nothing is bought there any more, until somebody fills them in again."
    confirm-label="Remove them"
    @confirm="leaving = false; send('DELETE', undefined, `The keys of ${account!.label} are gone.`)"
    @cancel="leaving = false"
  />
</template>

<style scoped>
fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 0.625rem; }
legend { padding: 0; margin-bottom: 0.5rem; }
.pick { display: flex; gap: 0.625rem; align-items: flex-start; font-size: 0.875rem; cursor: pointer; }
.pick input { accent-color: var(--primary); width: 1rem; height: 1rem; margin-top: 0.15rem; flex-shrink: 0; }
fieldset:disabled .pick { cursor: default; opacity: 0.7; }
.copy { display: flex; gap: 0.5rem; }
.copy .form-input { flex: 1; min-width: 0; }
p { margin: 0; font-size: 0.875rem; }
.away { margin-right: auto; }
</style>
