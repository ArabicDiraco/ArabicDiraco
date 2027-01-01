<script setup lang="ts">
import { Receipt, RefreshCw } from 'lucide-vue-next';

useHead({ title: 'Telebey Orders' });

type Status = 'processing' | 'paid' | 'fulfilled' | 'cancelled';
interface ApiOrder {
  id: string;
  userEmail: string;
  userName: string;
  items: Array<{ id: string; productName: string; variantName: string; unitPrice: number; quantity: number; simType?: string; homeId?: string; for?: ({ email: string; name: string } | null)[] }>;
  businessId?: string | null;
  totalCents: number;
  currency: string;
  status: Status;
  shipping: { name: string; phone: string; address: string; city: string; postcode: string; country: string } | null;
  tracking: string;
  paymentRef: string;
  paymentProblem?: string;
  refundedCents: number;
  sims: Array<{ iccid: string; simType: string; service: string | null; status: string }>;
  createdAt: string;
}

const { problem, money } = useTelebey();
const orders = ref<ApiOrder[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const LABEL: Record<Status, string> = { processing: 'Waiting for payment', paid: 'Paid, to send', fulfilled: 'Done', cancelled: 'Cancelled' };
type Tab = 'all' | 'check' | Status;
const tab = ref<Tab>('all');
const inTab = (o: ApiOrder, s: Tab) => s === 'all' || (s === 'check' ? !!o.paymentProblem : o.status === s);
const search = ref('');
const visible = computed(() => {
  const q = search.value.trim().toLowerCase();
  return orders.value.filter((o) => inTab(o, tab.value) && (!q || [o.id, o.userName, o.userEmail, o.shipping?.name, o.shipping?.phone, o.tracking, ...o.sims.map((s) => s.iccid)].join(' ').toLowerCase().includes(q)));
});
/** Who gets the lines that a company ordered. */
const forWhom = (i: ApiOrder['items'][number]) => (i.for ?? []).map((p) => p?.name || p?.email || 'a spare one').join(', ');
const count = (s: Tab) => orders.value.filter((o) => inTab(o, s)).length;
const tabs = computed(() => (['all', 'check', 'processing', 'paid', 'fulfilled', 'cancelled'] as const).filter((s) => s !== 'check' || count('check') > 0 || tab.value === 'check'));
const missing = (o: ApiOrder) => Math.max(0, o.items.reduce((n, i) => n + (i.simType ? i.quantity : 0), 0) - o.sims.length);

async function load() {
  loading.value = true;
  try {
    orders.value = (await $fetch<{ items: ApiOrder[] }>('/api/telebey/orders')).items;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

// Every step is confirmed: each one tells the customer something or moves stock.
const step = ref<{ order: ApiOrder; status: Status } | null>(null);
const tracking = ref('');
const saving = ref(false);
const stepError = ref('');
const STEP: Record<string, { title: string; text: string; button: string }> = {
  paid: { title: 'Mark as paid?', text: 'Do this once the money has arrived. The order gets its SIMs from stock.', button: 'Mark as paid' },
  fulfilled: { title: 'Mark as sent?', text: 'Put the SIMs listed on this order in the parcel. The customer sees the tracking number.', button: 'Mark as sent' },
  cancelled: { title: 'Cancel this order?', text: 'Unsent items go back to stock. SIMs the customer already has are blocked. Refund the payment afterwards with Refund.', button: 'Cancel order' },
};
function open(order: ApiOrder, status: Status) {
  tracking.value = '';
  stepError.value = '';
  step.value = { order, status };
}
async function confirmStep() {
  if (!step.value) return;
  saving.value = true;
  try {
    const { order, status } = step.value;
    await $fetch(`/api/telebey/orders/${order.id}`, { method: 'PATCH', body: { status, tracking: tracking.value } });
    notice.value = `Order ${order.id} updated.`;
    step.value = null;
    await load();
  } catch (e) {
    stepError.value = problem(e);
  } finally {
    saving.value = false;
  }
}

// A payment that doesn't fit its order: paid twice, paid after cancelling, or the wrong amount.
async function checked(o: ApiOrder) {
  saving.value = true;
  try {
    await $fetch(`/api/telebey/orders/${o.id}`, { method: 'PATCH', body: { checked: true } });
    notice.value = `Payment for ${o.id} checked.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  } finally {
    saving.value = false;
  }
}

// Refund
const refunding = ref<ApiOrder | null>(null);
const refundAmount = ref(0);
const canRefund = (o: ApiOrder) => o.refundedCents < o.totalCents && (o.status === 'paid' || o.status === 'fulfilled' || (o.status === 'cancelled' && !!o.paymentRef));
function openRefund(o: ApiOrder) {
  stepError.value = '';
  refundAmount.value = (o.totalCents - o.refundedCents) / 100;
  refunding.value = o;
}
async function confirmRefund() {
  if (!refunding.value) return;
  saving.value = true;
  stepError.value = '';
  try {
    await $fetch(`/api/telebey/orders/${refunding.value.id}/refund`, { method: 'POST', body: { cents: Math.round(Number(refundAmount.value) * 100) } });
    notice.value = `Refund for ${refunding.value.id} saved.`;
    refunding.value = null;
    await load();
  } catch (e) {
    stepError.value = problem(e);
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  const wanted = String(useRoute().query.show ?? '');
  if (wanted === 'check' || wanted in LABEL) tab.value = wanted as Tab;
  search.value = String(useRoute().query.find ?? '');
  load();
});
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Receipt :size="22" /> Orders</h1>
        <p class="cms-desc">Mark an order paid, pack the SIMs it lists, then mark it sent. Orders with only eSIMs finish by themselves once paid.</p>
      </div>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="load"><RefreshCw :size="15" /> Refresh</button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <div class="tb-tabs">
      <button v-for="s in tabs" :key="s" type="button" :class="['btn btn-sm', tab === s ? 'btn-primary' : 'btn-secondary']" :aria-pressed="tab === s" @click="tab = s">
        {{ s === 'all' ? 'All' : s === 'check' ? 'Payments to check' : LABEL[s] }} ({{ count(s) }})
      </button>
    </div>

    <input v-model="search" type="search" class="form-input tb-find" placeholder="Search by order, customer or SIM number" aria-label="Search orders" />
    <div class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead>
          <tr><th>Order</th><th>Customer</th><th>Items and SIMs</th><th>Total</th><th>Status</th></tr>
        </thead>
        <tbody>
          <tr v-for="o in visible" :key="o.id">
            <td>
              <strong class="mono">{{ o.id }}</strong>
              <div class="cms-muted">{{ new Date(o.createdAt).toLocaleString() }}</div>
            </td>
            <td>
              <div>{{ o.userName }}</div>
              <div class="cms-muted">{{ o.userEmail }}</div>
              <div v-if="o.businessId"><NuxtLink :to="`/telebey/companies?id=${o.businessId}`">For their company</NuxtLink></div>
              <div v-if="o.shipping" class="cms-muted">
                {{ o.shipping.name }}, {{ o.shipping.phone }}<br />{{ o.shipping.address }}<br />{{ [[o.shipping.city, o.shipping.postcode].filter(Boolean).join(' '), o.shipping.country].filter(Boolean).join(', ') }}
              </div>
            </td>
            <td>
              <div v-for="i in o.items" :key="i.id">{{ i.quantity }} × {{ i.productName }} <span class="cms-muted">{{ i.variantName }}</span><div v-if="forWhom(i)" class="cms-muted">For {{ forWhom(i) }}</div><div v-if="i.homeId"><NuxtLink :to="`/telebey/home-internet?find=${i.homeId}`">HomeNet address</NuxtLink></div></div>
              <div v-for="s in o.sims" :key="s.iccid" class="mono cms-muted">{{ s.simType === 'esim' ? 'eSIM' : 'SIM' }} {{ s.iccid }}</div>
              <div v-if="o.status === 'paid' && missing(o)" class="tb-short">Needs {{ missing(o) }} more in stock. <NuxtLink to="/telebey/sims">Import SIMs</NuxtLink></div>
            </td>
            <td><strong>{{ money(o.totalCents) }}</strong><div v-if="o.refundedCents" class="cms-muted">{{ money(o.refundedCents) }} paid back</div></td>
            <td>
              <div>{{ LABEL[o.status] }}</div>
              <div v-if="o.tracking" class="cms-muted">Tracking {{ o.tracking }}</div>
              <div v-if="o.paymentProblem" class="tb-short">Stripe: {{ o.paymentProblem }}</div>
              <div class="tb-actions">
                <button v-if="o.status === 'processing'" type="button" class="btn btn-primary btn-sm" @click="open(o, 'paid')">Mark as paid</button>
                <button v-if="o.status === 'paid'" type="button" class="btn btn-primary btn-sm" :disabled="missing(o) > 0" @click="open(o, 'fulfilled')">Mark as sent</button>
                <button v-if="o.status !== 'cancelled'" type="button" class="btn btn-secondary btn-sm" @click="open(o, 'cancelled')">Cancel</button>
                <button v-if="o.paymentProblem" type="button" class="btn btn-primary btn-sm" :disabled="saving" @click="checked(o)">Checked</button>
                <button v-if="canRefund(o)" type="button" class="btn btn-secondary btn-sm" @click="openRefund(o)">Refund</button>
              </div>
            </td>
          </tr>
          <tr v-if="!visible.length"><td colspan="5" class="cms-muted">{{ loading ? 'Loading…' : 'No orders here.' }}</td></tr>
        </tbody>
      </table>
    </div>

    <AppModal :open="!!step" :title="step ? STEP[step.status].title : ''" :busy="saving" @close="step = null">
      <form v-if="step" id="tb-step-form" class="cms-form" @submit.prevent="confirmStep">
        <p>{{ STEP[step.status].text }}</p>
        <label v-if="step.status === 'fulfilled'" class="cms-field"><span class="cms-label">Tracking number, if there is one</span><input v-model="tracking" class="form-input" /></label>
      </form>
      <template #footer>
        <span v-if="stepError" class="cms-field-error" role="alert">{{ stepError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="step = null">Go back</button>
        <button type="submit" form="tb-step-form" class="btn btn-primary" :disabled="saving">{{ step ? STEP[step.status].button : '' }}</button>
      </template>
    </AppModal>

    <AppModal :open="!!refunding" title="Give money back" :busy="saving" @close="refunding = null">
      <form v-if="refunding" id="tb-refund-form" class="cms-form" @submit.prevent="confirmRefund">
        <p>{{ refunding.paymentRef ? 'Stripe sends this back to the card the customer paid with. It can’t be undone.' : 'This order wasn’t paid by card. Pay the customer back yourself, then save it here.' }}</p>
        <label class="cms-field"><span class="cms-label">Amount (USD), at most {{ money(refunding.totalCents - refunding.refundedCents) }}</span><input v-model.number="refundAmount" type="number" min="0.01" step="0.01" :max="(refunding.totalCents - refunding.refundedCents) / 100" required class="form-input" /></label>
      </form>
      <template #footer>
        <span v-if="stepError" class="cms-field-error" role="alert">{{ stepError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="refunding = null">Go back</button>
        <button type="submit" form="tb-refund-form" class="btn btn-primary" :disabled="saving">{{ refunding?.paymentRef ? 'Refund the card' : 'Save refund' }}</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.cms-form > :not(.w-half) { grid-column: 1 / -1; }
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: middle; }
.tb-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-actions { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.5rem; }
.tb-tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 1rem; }
.tb-find { margin-bottom: 1rem; }
.tb-short { color: #b91c1c; font-weight: 600; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }
@media (max-width: 640px) {
  .tb-table thead { display: none; }
  .tb-table, .tb-table tbody, .tb-table tr, .tb-table td { display: block; }
  .tb-table tr { padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); }
  .tb-table td { padding: 0.25rem 0; border: 0; }
}
</style>
