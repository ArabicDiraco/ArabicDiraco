<script setup lang="ts">
defineProps<{
  title: string;
  value: string | number;
  subtitle?: string;
  change?: string;
  isPositive?: boolean;
}>();
</script>

<template>
  <div class="stat-card">
    <div class="stat-header">
      <span class="stat-title">{{ title }}</span>
      <span v-if="change" :class="['stat-change', isPositive ? 'positive' : 'negative']">
        {{ change }}
      </span>
    </div>
    <div class="stat-value">{{ value }}</div>
    <div v-if="subtitle" class="stat-subtitle">{{ subtitle }}</div>
  </div>
</template>

<style scoped>
.stat-card {
  background-color: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  transition: border-color 0.2s;
}
.stat-card:hover {
  border-color: var(--border-subtle);
}
.stat-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.stat-title {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.stat-value {
  font-size: 1.75rem;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.2;
}
.stat-subtitle {
  font-size: 0.75rem;
  color: var(--text-muted);
}
.stat-change {
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.15rem 0.4rem;
  border-radius: var(--radius-sm);
}
.stat-change.positive {
  background-color: var(--success-bg);
  color: var(--success);
}
.stat-change.negative {
  background-color: var(--danger-bg);
  color: var(--danger);
}
</style>
