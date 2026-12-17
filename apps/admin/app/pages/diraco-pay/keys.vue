<script setup lang="ts">
useHead({ title: 'Diraco Pay API keys' });

/** The merchants' DIRO API keys in use, and DIRO's audit trail. */
interface ApiKeyUse { merchant: string; name: string; prefix: string; mode: string; kind: string; lastUsedAtUtc: string | null; revokedAtUtc: string | null }
interface AuditRow { action: string; entityName: string; entityId: string; userEmail: string | null; at: string }

const { call } = useDiracoPayApi();
const keys = ref<ApiKeyUse[]>([]);
const audit = ref<AuditRow[]>([]);
const error = ref('');

onMounted(async () => {
  try {
    [keys.value, audit.value] = await Promise.all([call<ApiKeyUse[]>('/api/v1/diro/admin/api-usage'), call<AuditRow[]>('/api/v1/diro/admin/audit')]);
  } catch (err) {
    error.value = payError(err);
  }
});
</script>

<template>
  <div class="cms-page">
    <div class="cms-head"><div><h1 class="cms-title">API keys</h1><p class="cms-desc">Merchant keys in use, and what staff and the system changed.</p></div></div>
    <PayTabs />
    <p v-if="error" class="cms-error">{{ error }}</p>
    <section class="cms-card">
      <h2 class="cms-card-title">API keys in use</h2>
      <div v-if="keys.length" class="cms-table-wrap"><table class="cms-table">
        <thead><tr><th>Merchant</th><th>Key</th><th>Last used</th><th>State</th></tr></thead>
        <tbody><tr v-for="k in keys" :key="k.prefix">
          <td>{{ k.merchant }}<div class="cms-muted">{{ k.name }}</div></td>
          <td><code>{{ k.prefix }}</code><div class="cms-muted">{{ k.mode }} · {{ k.kind }}</div></td>
          <td class="cms-muted">{{ k.lastUsedAtUtc ? payDate(k.lastUsedAtUtc) : 'Never' }}</td>
          <td><span class="cms-badge" :class="k.revokedAtUtc ? 'danger' : 'published'">{{ k.revokedAtUtc ? 'Revoked' : 'Active' }}</span></td>
        </tr></tbody>
      </table></div>
      <p v-else class="cms-muted">No keys yet.</p>
    </section>
    <section class="cms-card">
      <h2 class="cms-card-title">Audit</h2>
      <div v-if="audit.length" class="cms-table-wrap"><table class="cms-table">
        <thead><tr><th>At</th><th>Action</th><th>What</th><th>By</th></tr></thead>
        <tbody><tr v-for="(a, i) in audit" :key="i">
          <td class="cms-muted">{{ payDate(a.at) }}</td><td><b>{{ a.action }}</b></td>
          <td>{{ a.entityName }} <span class="cms-mono">{{ a.entityId }}</span></td><td>{{ a.userEmail ?? 'system' }}</td>
        </tr></tbody>
      </table></div>
      <p v-else class="cms-muted">Nothing yet.</p>
    </section>
  </div>
</template>
