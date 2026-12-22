<script setup lang="ts">
import { Receipt, RefreshCw } from 'lucide-vue-next';

useHead({ title: 'Telebey Orders & Billing' });

interface ApiOrder {
  id: string;
  userEmail: string;
  userName: string;
  items: Array<{ productName: string; variantName: string; unitPrice: number; quantity: number }>;
  totalCents: number;
  currency: string;
  status: 'paid' | 'processing' | 'fulfilled' | 'cancelled';
  createdAt: string;
}

const { problem, money } = useTelebey();
const orders = ref<ApiOrder[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

async function load() {
  loading.value = true;
  try {
    const res = await $fetch<{ items: ApiOrder[] }>('/api/telebey/orders');
    orders.value = res.items;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function setStatus(o: ApiOrder, status: ApiOrder['status']) {
  try {
    await $fetch(`/api/telebey/orders/${o.id}`, { method: 'PATCH', body: { status } });
    notice.value = `Order ${o.id} marked ${status}.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Receipt :size="22" /> Telebey Orders &amp; Billing</h1>
        <p class="cms-desc">
          Orders placed on Telebey (/plans, /shop, /cart) via ApiGate. Update fulfillment status directly from Admin.
        </p>
      </div>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
        <RefreshCw :size="15" /> Refresh
      </button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="loading && !orders.length" class="cms-muted">Loading orders…</p>

    <div class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Customer</th>
            <th>Items</th>
            <th>Total</th>
            <th>Status</th>
            <th>Placed</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="o in orders" :key="o.id">
            <td class="mono"><strong>{{ o.id }}</strong></td>
            <td>
              <div>{{ o.userName || 'Telebey Customer' }}</div>
              <div class="cms-muted">{{ o.userEmail }}</div>
            </td>
            <td>
              <div v-for="(item, idx) in o.items" :key="idx">
                {{ item.quantity }} × {{ item.productName }} <span class="cms-muted">({{ item.variantName }})</span>
              </div>
            </td>
            <td><strong>{{ money(o.totalCents) }} {{ o.currency }}</strong></td>
            <td>
              <select
                class="form-input tb-status-select"
                :value="o.status"
                @change="setStatus(o, ($event.target as HTMLSelectElement).value as ApiOrder['status'])"
              >
                <option value="paid">Paid</option>
                <option value="processing">Processing</option>
                <option value="fulfilled">Fulfilled</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </td>
            <td class="mono cms-muted">{{ new Date(o.createdAt).toLocaleString() }}</td>
          </tr>
          <tr v-if="!loading && orders.length === 0">
            <td colspan="6" class="cms-muted">No orders yet. Checkout a plan or product on Telebey to see it here.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: middle; }
.tb-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-status-select { max-width: 145px; padding: 0.3rem 0.5rem; font-size: 0.82rem; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }
</style>
