<script setup lang="ts">
const props = defineProps<{
  page: number;
  pageSize: number;
  totalCount: number;
}>();

const emit = defineEmits<{
  (e: 'change', page: number): void;
}>();

const totalPages = computed(() => Math.max(1, Math.ceil(props.totalCount / props.pageSize)));
const canPrev = computed(() => props.page > 1);
const canNext = computed(() => props.page < totalPages.value);

const startRecord = computed(() => (props.page - 1) * props.pageSize + 1);
const endRecord = computed(() => Math.min(props.page * props.pageSize, props.totalCount));
</script>

<template>
  <div class="pagination">
    <div class="pagination-info">
      Showing <span class="font-semibold">{{ totalCount > 0 ? startRecord : 0 }}</span> to <span class="font-semibold">{{ endRecord }}</span> of <span class="font-semibold">{{ totalCount }}</span> results
    </div>
    <div class="pagination-controls">
      <button
        class="pagination-btn"
        :disabled="!canPrev"
        @click="emit('change', page - 1)"
      >
        Previous
      </button>
      <span class="pagination-page">Page {{ page }} of {{ totalPages }}</span>
      <button
        class="pagination-btn"
        :disabled="!canNext"
        @click="emit('change', page + 1)"
      >
        Next
      </button>
    </div>
  </div>
</template>

<style scoped>
.pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.875rem 1.25rem;
  border-top: 1px solid var(--border-color);
  background-color: var(--bg-card);
  font-size: 0.8125rem;
  color: var(--text-secondary);
}
.font-semibold {
  font-weight: 600;
  color: var(--text-primary);
}
.pagination-controls {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.pagination-btn {
  padding: 0.35rem 0.75rem;
  background-color: var(--bg-tertiary);
  color: var(--text-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  font-size: 0.8125rem;
  transition: all 0.2s;
}
.pagination-btn:hover:not(:disabled) {
  background-color: var(--bg-hover);
  border-color: var(--border-subtle);
}
.pagination-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.pagination-page {
  font-size: 0.8125rem;
}
</style>
