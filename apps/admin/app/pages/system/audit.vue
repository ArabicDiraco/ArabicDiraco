<script setup lang="ts">
const client = useArabicDiracoClient();
const logs = ref<any[]>([]);
const totalCount = ref(0);
const page = ref(1);

const loadLogs = async () => {
  try {
    const res = await client.getAuditLogs(page.value, 20);
    logs.value = res.items;
    totalCount.value = res.totalCount;
  } catch {}
};

onMounted(loadLogs);
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <div>
        <h1 class="page-title">Administrative Audit Trail</h1>
        <p class="page-desc">Immutable, append-only security logs of all privileged actions</p>
      </div>
    </div>
    <div class="table-container">
      <table class="data-table">
        <thead>
          <tr>
            <th>Action</th>
            <th>Target Entity</th>
            <th>Actor</th>
            <th>IP Address</th>
            <th>Timestamp (UTC)</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in logs" :key="l.id">
            <td class="font-semibold">{{ l.action }}</td>
            <td>{{ l.entityName }} <span v-if="l.entityId" class="text-xs text-muted">({{ l.entityId.slice(0, 8) }})</span></td>
            <td>{{ l.userEmail || 'System' }}</td>
            <td class="font-mono text-xs">{{ l.ipAddress || '127.0.0.1' }}</td>
            <td>{{ new Date(l.timestampUtc).toISOString() }}</td>
          </tr>
          <tr v-if="logs.length === 0">
            <td colspan="5" class="empty-cell">No administrative audit events recorded.</td>
          </tr>
        </tbody>
      </table>
      <Pagination :page="page" :page-size="20" :total-count="totalCount" @change="(p) => { page = p; loadLogs(); }" />
    </div>
  </div>
</template>

<style scoped>
.page-container { display: flex; flex-direction: column; gap: 1.25rem; }
.page-title { font-size: 1.5rem; font-weight: 700; color: var(--text-primary); }
.page-desc { font-size: 0.875rem; color: var(--text-muted); }
.table-container { background-color: var(--bg-card); border: 1px solid var(--border-color); border-radius: var(--radius-md); overflow: hidden; }
.data-table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
th { text-align: left; padding: 0.75rem 1.25rem; font-size: 0.75rem; text-transform: uppercase; color: var(--text-muted); border-bottom: 1px solid var(--border-color); background-color: var(--bg-secondary); }
td { padding: 0.875rem 1.25rem; border-bottom: 1px solid var(--border-color); color: var(--text-secondary); }
.font-semibold { font-weight: 600; color: var(--text-primary); }
.font-mono { font-family: var(--font-mono); }
.text-xs { font-size: 0.75rem; }
.text-muted { color: var(--text-muted); }
.empty-cell { text-align: center; padding: 3rem 0; color: var(--text-muted); }
</style>
