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
  padding: 0.125rem 0.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.25;
  border: 1px solid transparent;
  text-transform: capitalize;
}
.status-badge.success {
  background-color: var(--success-bg);
  color: var(--success);
  border-color: color-mix(in oklch, var(--success) 22%, transparent);
}
.status-badge.warning {
  background-color: var(--warning-bg);
  color: var(--warning-foreground);
  border-color: color-mix(in oklch, var(--warning) 28%, transparent);
}
.status-badge.danger {
  background-color: var(--danger-bg);
  color: var(--destructive);
  border-color: color-mix(in oklch, var(--destructive) 28%, transparent);
}
.status-badge.info {
  background-color: var(--secondary);
  color: var(--secondary-foreground);
  border-color: var(--border);
}
</style>
