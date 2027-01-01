<script setup lang="ts">
import { LogOut, RefreshCw, Send, Trash2, Users } from 'lucide-vue-next';

useHead({ title: 'Telebey Customers' });

interface Customer { email: string; name: string; phone: string; lines: number; activeLines: number; orders: number; spentCents: number; since: string; accounts: number; deleteAskedAt: string | null }
interface Account {
  userId: string; sure: boolean; askedToDelete: boolean; lines: number; orders: number;
  devices: { id: string; app: string; system: string; country: string; signedInAt: string; seenAt: string }[];
}
interface Detail {
  customer: Customer;
  accounts: Account[];
  sims: { id: string; iccid: string; msisdn: string; nickname: string; status: string; planName: string | null; planDataLimitMb: number | null; dataUsedMb: number; usageAt: string | null; expiresAt: string | null; hidden: boolean; country: string; network: string }[];
  orders: { id: string; status: string; totalCents: number; refundedCents: number; createdAt: string; items: { productName: string }[] }[];
  messages: { id: string; subject: string; status: string; createdAt: string }[];
  notices: { id: string; title: string; text: string; createdAt: string; read: boolean }[];
}

const { problem, money, gb } = useTelebey();
const items = ref<Customer[]>([]);
const loading = ref(true);
const error = ref('');
const search = ref('');
const LIMIT = 200;
const matching = computed(() => {
  const q = search.value.trim().toLowerCase();
  return items.value.filter((c) => !q || `${c.email} ${c.name} ${c.phone}`.toLowerCase().includes(q));
});

async function load() {
  loading.value = true;
  try {
    items.value = (await $fetch<{ items: Customer[] }>('/api/telebey/customers')).items;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

const detail = ref<Detail | null>(null);
const form = ref({ title: '', text: '' });
const sending = ref(false);
const sent = ref('');
const formError = ref('');
async function open(c: Customer) {
  form.value = { title: '', text: '' };
  sent.value = formError.value = eraseError.value = deleted.value = ended.value = '';
  try {
    detail.value = await $fetch<Detail>('/api/telebey/customers', { query: { email: c.email } });
  } catch (e) {
    error.value = problem(e);
  }
}
async function send() {
  if (!detail.value) return;
  sending.value = true;
  formError.value = '';
  try {
    await $fetch('/api/telebey/notices', { method: 'POST', body: { to: detail.value.customer.email, ...form.value } });
    sent.value = 'Sent.';
    form.value = { title: '', text: '' };
  } catch (e) {
    formError.value = problem(e);
  } finally {
    sending.value = false;
  }
}
const erasing = ref(false);
const eraseError = ref('');
const deleted = ref('');
/** With more than one account on the address, `account` says which one goes. */
const goes = ref<{ account?: Account } | null>(null);
async function erase() {
  if (!detail.value || !goes.value) return;
  const { email } = detail.value.customer;
  const user = goes.value.account?.userId;
  goes.value = null;
  erasing.value = true;
  eraseError.value = '';
  try {
    await $fetch('/api/telebey/customers', { method: 'DELETE', query: { email, user } });
    detail.value = null;
    deleted.value = `${user ? `That account of ${email}` : email} is deleted. If a line didn’t block at the supplier, it is listed under Supplier.`;
    await load();
  } catch (e) {
    eraseError.value = problem(e);
  } finally {
    erasing.value = false;
  }
}
const day = (iso: string) => new Date(iso).toLocaleDateString();

const ending = ref(false);
const ended = ref('');
/** For a customer who lost their phone, or when somebody else is in their account. */
async function signOut(a: Account) {
  if (!detail.value) return;
  ending.value = true;
  ended.value = '';
  try {
    await $fetch('/api/telebey/devices', { method: 'DELETE', query: { user: a.userId } });
    a.devices = [];
    ended.value = 'Signed out everywhere. Their key for programs and phone codes in Cloud stopped too.';
  } catch (e) {
    ended.value = problem(e);
  } finally {
    ending.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Users :size="22" /> Customers</h1>
        <p class="cms-desc">Everybody with a line or an order, or who saved their settings. Open one to see their lines, orders and questions.</p>
      </div>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="load"><RefreshCw :size="15" /> Refresh</button>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <p v-if="deleted" role="status">{{ deleted }}</p>
    <input v-model="search" type="search" class="form-input" placeholder="Search by name, email or phone" aria-label="Search customers" style="margin-bottom: 1rem" />

    <div class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead><tr><th>Customer</th><th>Phone</th><th>Lines</th><th>Orders</th><th>Spent</th><th>Since</th><th></th></tr></thead>
        <tbody>
          <tr v-for="c in matching.slice(0, LIMIT)" :key="c.email">
            <td><strong>{{ c.name || c.email }}</strong><div v-if="c.name" class="cms-muted">{{ c.email }}</div><span v-if="c.accounts > 1" class="cms-badge">{{ c.accounts }} accounts</span> <span v-if="c.deleteAskedAt" class="cms-badge danger">Delete account, asked {{ day(c.deleteAskedAt) }}</span></td>
            <td>{{ c.phone || '—' }}</td>
            <td>{{ c.activeLines }} active<span v-if="c.lines > c.activeLines" class="cms-muted"> of {{ c.lines }}</span></td>
            <td>{{ c.orders }}</td>
            <td>{{ money(c.spentCents) }}</td>
            <td>{{ day(c.since) }}</td>
            <td><button type="button" class="btn btn-secondary btn-sm" @click="open(c)">Open</button></td>
          </tr>
          <tr v-if="!matching.length"><td colspan="7" class="cms-muted">{{ loading ? 'Loading…' : 'No customers here.' }}</td></tr>
        </tbody>
      </table>
    </div>
    <p v-if="matching.length > LIMIT" class="cms-muted">Showing the first {{ LIMIT }} of {{ matching.length }}. Search to narrow it down.</p>

    <AppModal :open="!!detail" size="lg" :title="detail?.customer.name || detail?.customer.email || ''" @close="detail = null">
      <div v-if="detail" class="tb-detail">
        <p class="cms-muted">{{ detail.customer.email }}<template v-if="detail.customer.phone">, {{ detail.customer.phone }}</template></p>
        <h3>Signed in on</h3>
        <p v-if="detail.accounts.length > 1"><strong>{{ detail.accounts.length }} accounts use this address.</strong> Only the one that confirmed it sees what belongs to the address.</p>
        <p v-if="!detail.accounts.length" class="cms-muted">Never signed in.</p>
        <div v-for="(a, i) in detail.accounts" :key="a.userId" class="account">
          <p v-if="detail.accounts.length > 1"><strong>Account {{ i + 1 }}</strong><span class="cms-muted">, {{ a.sure ? 'address confirmed' : 'address not confirmed' }}, {{ a.lines }} {{ a.lines === 1 ? 'line' : 'lines' }}, {{ a.orders }} {{ a.orders === 1 ? 'order' : 'orders' }}</span></p>
          <p v-else-if="!a.sure" class="cms-muted">They haven’t confirmed this address yet.</p>
          <ul>
            <li v-for="d in a.devices" :key="d.id">{{ d.app }}<template v-if="d.system"> on {{ d.system }}</template><span class="cms-muted"><template v-if="d.country">, {{ d.country }}</template>, last seen {{ new Date(d.seenAt).toLocaleString() }}</span></li>
          </ul>
          <button v-if="a.devices.length" type="button" class="btn btn-secondary btn-sm" :disabled="ending" @click="signOut(a)"><LogOut :size="14" /> Sign out everywhere</button>
          <p v-else class="cms-muted">Not signed in now.</p>
        </div>
        <p v-if="ended" role="status">{{ ended }}</p>
        <h3>Lines</h3>
        <p v-if="!detail.sims.length" class="cms-muted">None.</p>
        <ul>
          <li v-for="s in detail.sims" :key="s.id">
            <strong>{{ s.nickname || (s.msisdn ? `+${s.msisdn}` : s.iccid) }}</strong> {{ s.planName }}, {{ s.status }}
            <div class="cms-muted">
              {{ s.usageAt ? `${gb(s.dataUsedMb)} GB used${(s.planDataLimitMb ?? -1) > 0 ? ` of ${gb(s.planDataLimitMb!)} GB` : ''}, updated ${new Date(s.usageAt).toLocaleString()}` : 'No reading yet' }}<template v-if="s.expiresAt">. Until {{ day(s.expiresAt) }}</template><template v-if="s.country">. {{ s.country }} {{ s.network }}</template><template v-if="s.hidden">. Removed from their account</template>
            </div>
          </li>
        </ul>
        <h3>Orders</h3>
        <p v-if="!detail.orders.length" class="cms-muted">None.</p>
        <ul>
          <li v-for="o in detail.orders" :key="o.id"><span class="mono">{{ o.id }}</span> {{ money(o.totalCents) }}, {{ o.status }}<template v-if="o.refundedCents">, {{ money(o.refundedCents) }} paid back</template><div class="cms-muted">{{ day(o.createdAt) }}, {{ o.items.map((i) => i.productName).join(', ') }}</div></li>
        </ul>
        <h3>Questions</h3>
        <p v-if="!detail.messages.length" class="cms-muted">None.</p>
        <ul><li v-for="m in detail.messages" :key="m.id">{{ m.subject }}, {{ m.status.replace('_', ' ') }} <span class="cms-muted">{{ day(m.createdAt) }}</span></li></ul>
        <h3>Notifications they got</h3>
        <p v-if="!detail.notices.length" class="cms-muted">None.</p>
        <ul><li v-for="n in detail.notices.slice(0, 8)" :key="n.id">{{ n.title }} <span class="cms-muted">{{ day(n.createdAt) }}, {{ n.read ? 'read' : 'not read' }}</span></li></ul>
        <h3>Send a notification</h3>
        <form class="cms-form" @submit.prevent="send">
          <label class="cms-field w-full"><span class="cms-label">Title</span><input v-model="form.title" required maxlength="100" class="form-input" /></label>
          <label class="cms-field w-full"><span class="cms-label">Message</span><textarea v-model="form.text" required maxlength="1000" rows="3" class="form-input" /></label>
          <div class="w-full">
            <button type="submit" class="btn btn-primary" :disabled="sending"><Send :size="15" /> Send</button>
            <span v-if="sent" role="status">&nbsp;{{ sent }}</span><span v-if="formError" class="cms-field-error" role="alert">&nbsp;{{ formError }}</span>
          </div>
        </form>
        <h3>Delete this customer</h3>
        <p v-if="detail.customer.deleteAskedAt"><strong>They asked for this on {{ day(detail.customer.deleteAskedAt) }}.</strong> The app promises it within 30 days.</p>
        <p class="cms-muted">Blocks their lines, also at the supplier, and removes their name, email, phone, addresses, messages and posts. Orders stay without a name, for your books. This can’t be undone.</p>
        <template v-if="detail.accounts.length > 1">
          <p>More than one account uses this address, so choose which one goes.</p>
          <button v-for="(a, i) in detail.accounts" :key="a.userId" type="button" class="btn btn-danger erase" :disabled="erasing" @click="goes = { account: a }"><Trash2 :size="15" /> Delete account {{ i + 1 }}{{ a.askedToDelete ? ', which asked for it' : '' }}</button>
        </template>
        <button v-else type="button" class="btn btn-danger erase" :disabled="erasing" @click="goes = {}"><Trash2 :size="15" /> Delete this customer</button>
        <p v-if="eraseError" class="cms-field-error" role="alert">{{ eraseError }}</p>
      </div>
    </AppModal>
    <ConfirmDialog
      :is-open="!!goes" danger title="Delete for good?"
      :message="`${goes?.account ? 'One account of ' : ''}${detail?.customer.email}. Their lines are blocked and their details are removed. This can’t be undone.`"
      confirm-label="Delete" @confirm="erase" @cancel="goes = null"
    />
  </div>
</template>

<style scoped>
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); }
.tb-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-detail h3 { margin: 1.2rem 0 0.4rem; font-size: 0.98rem; }
.tb-detail ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.5rem; }
.tb-detail li { overflow-wrap: anywhere; }
.account + .account { margin-top: 1rem; }
.account ul { margin-bottom: 0.5rem; }
.erase { margin: 0.75rem 0.5rem 0 0; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }
</style>
