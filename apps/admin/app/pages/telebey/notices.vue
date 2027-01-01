<script setup lang="ts">
import { Bell, Send } from 'lucide-vue-next';

useHead({ title: 'Telebey Notifications' });

interface Sent { id: string; userEmail: string; title: string; text: string; email: string; createdAt: string; read: boolean }

const { problem } = useTelebey();
const items = ref<Sent[]>([]);
const mailOn = ref(true);
const error = ref('');
const notice = ref('');
const loading = ref(true);
const sending = ref(false);
const asking = ref(false);
const form = ref({ who: 'one', to: '', title: '', text: '' });

async function load() {
  loading.value = true;
  try {
    const res = await $fetch<{ items: Sent[]; mailOn: boolean }>('/api/telebey/notices/sent');
    items.value = res.items;
    mailOn.value = res.mailOn;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}
async function send() {
  asking.value = false;
  sending.value = true;
  try {
    const f = form.value;
    const { sent } = await $fetch<{ sent: number }>('/api/telebey/notices', { method: 'POST', body: { to: f.who === 'all' ? 'all' : f.to, title: f.title, text: f.text } });
    notice.value = `Sent to ${sent} ${sent === 1 ? 'customer' : 'customers'}.`;
    form.value = { who: 'one', to: '', title: '', text: '' };
    await load();
  } catch (e) {
    error.value = problem(e);
  } finally {
    sending.value = false;
  }
}
const submit = () => (form.value.who === 'all' ? (asking.value = true) : send());
onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Bell :size="22" /> Notifications</h1>
        <p class="cms-desc">Customers see these in their account and in the app{{ mailOn ? ', and get them by email' : '' }}. Data warnings, ending plans and payments are sent by themselves.</p>
      </div>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>
    <p v-if="!mailOn" class="cms-muted">Email is off. Set SMTP_URL and MAIL_FROM on the server to turn it on.</p>

    <form class="cms-card cms-form tb-send" @submit.prevent="submit">
      <label class="cms-field w-half"><span class="cms-label">To</span>
        <select v-model="form.who" class="form-input"><option value="one">One customer</option><option value="all">All customers</option></select>
      </label>
      <label v-if="form.who === 'one'" class="cms-field w-half"><span class="cms-label">Their email</span><input v-model="form.to" type="email" required class="form-input" /></label>
      <label class="cms-field w-full"><span class="cms-label">Title</span><input v-model="form.title" required maxlength="100" class="form-input" /></label>
      <label class="cms-field w-full"><span class="cms-label">Message</span><textarea v-model="form.text" required maxlength="1000" rows="4" class="form-input" /></label>
      <div class="w-full"><button type="submit" class="btn btn-primary" :disabled="sending"><Send :size="15" /> {{ sending ? 'Sending…' : 'Send' }}</button></div>
    </form>

    <div class="cms-card tb-table-wrap">
      <table class="tb-table">
        <thead><tr><th>Time</th><th>Customer</th><th>Message</th><th>Seen</th><th>Email</th></tr></thead>
        <tbody>
          <tr v-for="n in items" :key="n.id">
            <td>{{ new Date(n.createdAt).toLocaleString() }}</td><td>{{ n.userEmail }}</td>
            <td><strong>{{ n.title }}</strong><div class="cms-muted">{{ n.text }}</div></td>
            <td>{{ n.read ? 'Yes' : 'Not yet' }}</td><td>{{ n.email || '—' }}</td>
          </tr>
          <tr v-if="!items.length"><td colspan="5" class="cms-muted">{{ loading ? 'Loading…' : 'Nothing sent yet.' }}</td></tr>
        </tbody>
      </table>
    </div>

    <ConfirmDialog :is-open="asking" title="Send this to all customers?" :message="form.title" confirm-label="Send to all" @confirm="send" @cancel="asking = false" />
  </div>
</template>

<style scoped>
.tb-send { margin-bottom: 1rem; }
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.7rem 0.9rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: top; }
.tb-table th { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
</style>
