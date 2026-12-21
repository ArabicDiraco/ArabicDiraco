<script setup lang="ts">
import { Inbox, RefreshCw, Trash2 } from 'lucide-vue-next';

useHead({ title: 'HomeNet Viewing Leads' });

interface HomeNetLead {
  id: string;
  propertyId: string | null;
  propertyTitle: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  preferredDate: string | null;
  status: 'new' | 'contacted' | 'scheduled' | 'closed';
  createdAt: string;
}

const leads = ref<HomeNetLead[]>([]);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    const res = await $fetch<{ items: HomeNetLead[] }>('/api/homenet/leads');
    leads.value = res.items || [];
  } finally {
    loading.value = false;
  }
}

async function setStatus(lead: HomeNetLead, status: string) {
  await $fetch(`/api/homenet/leads/${lead.id}`, { method: 'PATCH', body: { status } });
  await load();
}

async function removeLead(lead: HomeNetLead) {
  await $fetch(`/api/homenet/leads/${lead.id}`, { method: 'DELETE' });
  await load();
}

onMounted(load);
</script>

<template>
  <div class="hn-admin">
    <div class="hn-head">
      <div>
        <h1 class="hn-title"><Inbox :size="22" /> HomeNet Viewing Leads</h1>
        <p class="hn-sub">Viewing requests and buyer inquiries submitted on HomeNet properties.</p>
      </div>
      <button type="button" class="hn-btn" @click="load" :disabled="loading"><RefreshCw :size="15" /> Refresh</button>
    </div>

    <div class="hn-card">
      <table class="hn-table">
        <thead>
          <tr>
            <th>Client</th>
            <th>Property</th>
            <th>Message</th>
            <th>Preferred Date</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="6" class="hn-empty">Loading leads…</td></tr>
          <tr v-else-if="leads.length === 0"><td colspan="6" class="hn-empty">No viewing requests yet. Inquiries submitted on /homenet appear here instantly.</td></tr>
          <tr v-for="l in leads" :key="l.id">
            <td>
              <strong>{{ l.name }}</strong>
              <div class="muted">{{ l.email }}<span v-if="l.phone"> · {{ l.phone }}</span></div>
            </td>
            <td>{{ l.propertyTitle || 'General inquiry' }}</td>
            <td>{{ l.message }}</td>
            <td>{{ l.preferredDate || '—' }}</td>
            <td>
              <select class="hn-status" :value="l.status" @change="setStatus(l, ($event.target as HTMLSelectElement).value)">
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="scheduled">Scheduled</option>
                <option value="closed">Closed</option>
              </select>
            </td>
            <td>
              <button type="button" class="hn-del" @click="removeLead(l)" title="Delete"><Trash2 :size="15" /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.hn-admin { display: grid; gap: 1.25rem; }
.hn-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; }
.hn-title { margin: 0; display: flex; align-items: center; gap: 0.5rem; font-size: 1.4rem; }
.hn-sub { margin: 0.25rem 0 0; color: #64748b; font-size: 0.9rem; }
.hn-btn { display: inline-flex; align-items: center; gap: 0.4rem; height: 2.35rem; padding: 0 0.95rem; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; font-weight: 600; font-size: 0.85rem; cursor: pointer; }
.hn-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: auto; }
.hn-table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
.hn-table th, .hn-table td { padding: 0.8rem 0.9rem; border-bottom: 1px solid #f1f5f9; text-align: left; }
.hn-table th { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; background: #f8fafc; }
.muted { color: #64748b; font-size: 0.78rem; }
.hn-status { height: 2rem; padding: 0 0.5rem; border-radius: 6px; border: 1px solid #cbd5e1; background: #fff; font: inherit; font-size: 0.8rem; }
.hn-del { border: 1px solid #e2e8f0; background: #fff; border-radius: 6px; padding: 0.35rem; cursor: pointer; color: #64748b; }
.hn-del:hover { color: #dc2626; }
.hn-empty { text-align: center; color: #64748b; padding: 2rem !important; }
</style>
