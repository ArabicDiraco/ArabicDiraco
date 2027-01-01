<script setup lang="ts">
import { KeyRound, LogOut, RefreshCw, ShieldOff, UserCheck } from 'lucide-vue-next';

useHead({ title: 'Administrators' });

interface Inside { id: string; device: string; address: string; since: string; seenAt: string; here: boolean }
interface Person { id: string; name: string; role: string; admin: boolean; seenAt: string; passkeys: number; apps: number; recovery: number; inside: Inside[] }
interface State { people: Person[]; invites: { madeBy: string; madeAt: string; endsAt: string }[] }

const { problem } = useTelebey();
const { door } = useAuth();
const data = ref<State | null>(null);
const busy = ref(true);
const error = ref('');
const notice = ref('');
const code = ref<{ code: string; endsAt: string } | null>(null);
const taking = ref<Person | null>(null);

const when = (at: string) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const steps = (p: Person) =>
  [p.passkeys && `${p.passkeys} ${p.passkeys === 1 ? 'passkey' : 'passkeys'}`, p.apps && `${p.apps} code ${p.apps === 1 ? 'app' : 'apps'}`].filter(Boolean).join(', ') || 'None yet';

async function run(job?: () => Promise<string | void>) {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    notice.value = (await job?.()) || '';
    data.value = await $fetch<State>('/api/telebey/admin/people');
  } catch (e) {
    error.value = problem(e);
  } finally {
    busy.value = false;
  }
}
const ask = <T,>(body: Record<string, unknown>) => $fetch<T>('/api/telebey/admin/people', { method: 'POST', body });

const invite = () => run(async () => {
  code.value = await ask<{ code: string; endsAt: string }>({ action: 'invite' });
});
const end = (p: Person, i?: Inside) => run(async () => {
  const { ended } = await ask<{ ended: number }>({ action: 'end', admin: p.id, pass: i?.id });
  return ended ? `${p.name} is signed out${i ? ` on ${i.device}` : ''}.` : `${p.name} wasn’t signed in any more.`;
});
const take = () => run(async () => {
  const p = taking.value!;
  taking.value = null;
  await ask({ action: 'reset', admin: p.id });
  return `${p.name} is signed out and needs a new setup code to come in. Close their account under Users as well if they left.`;
});
onMounted(() => run());
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><UserCheck :size="22" /> Administrators</h1>
        <p class="cms-desc">Everybody who comes in here, with a password and a second step. Accounts and roles themselves are under Users.</p>
      </div>
      <div class="people-actions">
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="run()"><RefreshCw :size="15" /> Refresh</button>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="invite"><KeyRound :size="15" /> Make a setup code</button>
      </div>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <p v-if="notice" role="status">{{ notice }}</p>

    <section v-for="p in data?.people" :key="p.id" class="cms-card person">
      <div class="person-head">
        <div>
          <h2>{{ p.name }}<template v-if="p.id === door?.who.id"> (you)</template></h2>
          <p class="cms-muted">{{ p.role }}. Second step: {{ steps(p) }}. {{ p.recovery }} recovery {{ p.recovery === 1 ? 'code' : 'codes' }} left.</p>
        </div>
        <div v-if="p.id !== door?.who.id" class="people-actions">
          <button v-if="p.inside.length" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="end(p)"><LogOut :size="14" /> Sign out</button>
          <button v-if="p.passkeys + p.apps" type="button" class="btn btn-danger btn-sm" :disabled="busy" @click="taking = p"><ShieldOff :size="14" /> Take away</button>
        </div>
        <NuxtLink v-else to="/second-step" class="btn btn-secondary btn-sm">Your second step</NuxtLink>
      </div>
      <ul v-if="p.inside.length">
        <li v-for="i in p.inside" :key="i.id">
          <span>{{ i.device }}<template v-if="i.here">, here</template><span class="cms-muted"> from {{ i.address || 'an unknown address' }}, since {{ when(i.since) }}</span></span>
          <button v-if="!i.here" type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="end(p, i)">Sign out</button>
        </li>
      </ul>
      <p v-else class="cms-muted">Not signed in now. Last seen {{ when(p.seenAt) }}.</p>
    </section>
    <p v-if="!data && busy" class="cms-muted">Loading…</p>
    <p v-if="data?.invites.length" class="cms-muted">Waiting: {{ data.invites.length }} setup {{ data.invites.length === 1 ? 'code' : 'codes' }} that nobody used yet.</p>

    <AppModal :open="!!code" size="sm" title="Setup code" @close="code = null">
      <p>Give this to your colleague, not by email. After signing in with their own password, they type it to set up their second step.</p>
      <p class="setup-code">{{ code?.code }}</p>
      <p class="cms-muted">It works once, until {{ code ? when(code.endsAt) : '' }}. You see it only now.</p>
    </AppModal>
    <ConfirmDialog
      :is-open="!!taking" danger :title="`Take away the second step of ${taking?.name}?`"
      message="For somebody who left or lost everything. They are signed out right away, and can only come back with a new setup code."
      confirm-label="Take away" @confirm="take" @cancel="taking = null"
    />
  </div>
</template>

<style scoped>
.people-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.person { margin-bottom: 1rem; }
.person-head { display: flex; flex-wrap: wrap; align-items: start; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.75rem; }
.person h2 { font-size: 1rem; font-weight: 600; }
.person ul { list-style: none; margin: 0; padding: 0; }
.person li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.6rem 0; border-top: 1px solid var(--border); font-size: 0.875rem; }
.setup-code { margin: 1rem 0; text-align: center; font-family: var(--font-mono); font-size: 1.25rem; letter-spacing: 0.06em; }
</style>
