<script setup lang="ts">
import { Plus, Trash2, UserCheck } from 'lucide-vue-next';

useHead({ title: 'HomeNet Agents' });

interface HomeNetAgent {
  id: string;
  name: string;
  agency: string;
  role: string;
  phone: string;
  email: string;
  city: string;
  bio: string;
  avatarUrl: string;
  rating: number;
  verified: boolean;
  listingsCount?: number;
}

const agents = ref<HomeNetAgent[]>([]);
const loading = ref(true);
const open = ref(false);
const saving = ref(false);
const draft = reactive({
  name: '',
  agency: 'HomeNet Advisory',
  role: 'Property Advisor',
  city: 'Dubai',
  phone: '',
  email: '',
  bio: '',
  avatarUrl: '/homenet/images/person1.jpg',
});

const webOrigin = 'http://localhost:3000';

async function load() {
  loading.value = true;
  try {
    const res = await $fetch<{ items: HomeNetAgent[] }>('/api/homenet/agents');
    agents.value = res.items || [];
  } finally {
    loading.value = false;
  }
}

async function addAgent() {
  saving.value = true;
  try {
    await $fetch('/api/homenet/agents', { method: 'POST', body: draft });
    open.value = false;
    draft.name = '';
    draft.phone = '';
    draft.email = '';
    draft.bio = '';
    await load();
  } finally {
    saving.value = false;
  }
}

async function removeAgent(a: HomeNetAgent) {
  if (!confirm(`Remove advisor "${a.name}"?`)) return;
  await $fetch(`/api/homenet/agents/${a.id}`, { method: 'DELETE' });
  await load();
}

onMounted(load);
</script>

<template>
  <div class="hn-admin">
    <div class="hn-head">
      <div>
        <h1 class="hn-title"><UserCheck :size="22" /> HomeNet Advisors &amp; Agents</h1>
        <p class="hn-sub">Manage verified real estate agents assigned to HomeNet listings.</p>
      </div>
      <button type="button" class="hn-btn primary" @click="open = true"><Plus :size="15" /> Add Advisor</button>
    </div>

    <div class="hn-grid">
      <div v-for="a in agents" :key="a.id" class="hn-agent">
        <img :src="a.avatarUrl.startsWith('http') ? a.avatarUrl : `${webOrigin}${a.avatarUrl}`" alt="" />
        <div class="hn-agent-body">
          <strong>{{ a.name }}</strong>
          <p class="muted">{{ a.agency }} · {{ a.city }} · ★ {{ a.rating.toFixed(1) }}</p>
          <p>{{ a.bio }}</p>
          <small>{{ a.listingsCount ?? 0 }} active listings · {{ a.phone }} · {{ a.email }}</small>
        </div>
        <button type="button" class="hn-del" @click="removeAgent(a)" title="Delete"><Trash2 :size="15" /></button>
      </div>
    </div>

    <div v-if="open" class="hn-modal-bg" @click.self="open = false">
      <div class="hn-modal">
        <h2>New Advisor</h2>
        <form class="hn-form" @submit.prevent="addAgent">
          <label>Name *<input v-model="draft.name" required class="hn-input" /></label>
          <label>Agency *<input v-model="draft.agency" required class="hn-input" /></label>
          <label>City<input v-model="draft.city" class="hn-input" /></label>
          <label>Phone<input v-model="draft.phone" class="hn-input" /></label>
          <label class="span-2">Email<input v-model="draft.email" type="email" class="hn-input" /></label>
          <label class="span-2">Bio<textarea v-model="draft.bio" rows="2" class="hn-input"></textarea></label>
          <div class="hn-modal-actions span-2">
            <button type="button" class="hn-btn" @click="open = false">Cancel</button>
            <button type="submit" class="hn-btn primary" :disabled="saving">{{ saving ? 'Saving…' : 'Create advisor' }}</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hn-admin { display: grid; gap: 1.25rem; }
.hn-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
.hn-title { margin: 0; display: flex; align-items: center; gap: 0.5rem; font-size: 1.4rem; }
.hn-sub { margin: 0.25rem 0 0; color: #64748b; font-size: 0.9rem; }
.hn-btn { display: inline-flex; align-items: center; gap: 0.4rem; height: 2.35rem; padding: 0 0.95rem; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; font-weight: 600; font-size: 0.85rem; cursor: pointer; }
.hn-btn.primary { background: #121417; border-color: #121417; color: #fff; }
.hn-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 1rem; }
.hn-agent { display: flex; gap: 0.9rem; padding: 1rem; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; align-items: flex-start; }
.hn-agent img { width: 52px; height: 52px; border-radius: 50%; object-fit: cover; flex: none; }
.hn-agent-body { flex: 1; min-width: 0; display: grid; gap: 0.25rem; font-size: 0.875rem; }
.hn-agent-body p { margin: 0; }
.muted { color: #64748b; font-size: 0.8rem; }
.hn-del { border: 1px solid #e2e8f0; background: #fff; border-radius: 6px; padding: 0.35rem; cursor: pointer; color: #64748b; }
.hn-del:hover { color: #dc2626; }
.hn-modal-bg { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: grid; place-items: center; z-index: 60; padding: 1rem; }
.hn-modal { width: min(500px, 100%); background: #fff; border-radius: 14px; padding: 1.4rem; }
.hn-modal h2 { margin: 0 0 1rem; font-size: 1.15rem; }
.hn-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
.hn-form label { display: grid; gap: 0.25rem; font-size: 0.8rem; font-weight: 600; }
.hn-input { height: 2.3rem; padding: 0 0.7rem; border: 1px solid #cbd5e1; border-radius: 8px; font: inherit; }
textarea.hn-input { height: auto; padding: 0.5rem 0.7rem; }
.span-2 { grid-column: 1 / -1; }
.hn-modal-actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
</style>
