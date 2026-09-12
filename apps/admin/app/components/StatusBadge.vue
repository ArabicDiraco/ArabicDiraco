<script setup lang="ts">
const props = defineProps<{
  status: string | number;
  label?: string;
}>();

const normalized = computed(() => {
  const s = String(props.status).toUpperCase();
  if (['PUBLISHED', 'ACTIVE', 'READY', 'COMPLETED', 'HEALTHY', 'APPROVED', 'VERIFIED'].includes(s)) return 'success';
  if (['PENDING', 'SUBMITTED', 'UNDERREVIEW', 'EDITOR_REVIEW', 'QUEUED', 'PROCESSING', 'SCHEDULED'].includes(s)) return 'warning';
  if (['FAILED', 'FAILED_PERMANENTLY', 'DEAD_LETTER', 'DEADLETTER', 'BANNED', 'SUSPENDED', 'DELETED', 'UNHEALTHY', 'REJECTED'].includes(s)) return 'danger';
  return 'info';
});

const displayLabel = computed(() => props.label || String(props.status));
</script>

<template>
  <span :class="['status-badge', normalized]">
    {{ displayLabel }}
  </span>
</template>

<style scoped>
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.2rem 0.55rem;
  border-radius: var(--radius-sm);
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: capitalize;
}
.status-badge.success {
  background-color: var(--success-bg);
  color: var(--success);
}
.status-badge.warning {
  background-color: var(--warning-bg);
  color: var(--warning);
}
.status-badge.danger {
  background-color: var(--danger-bg);
  color: var(--danger);
}
.status-badge.info {
  background-color: var(--info-bg);
  color: var(--info);
}
</style>
