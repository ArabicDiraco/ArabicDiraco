<script setup lang="ts">
const props = defineProps<{
  modelValue?: string;
  placeholder?: string;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
  (e: 'search'): void;
}>();

let debounceTimer: any = null;

const onInput = (e: Event) => {
  const val = (e.target as HTMLInputElement).value;
  emit('update:modelValue', val);
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    emit('search');
  }, 300);
};
</script>

<template>
  <div class="filter-bar">
    <div class="search-box">
      <input
        type="text"
        :value="modelValue"
        :placeholder="placeholder || 'Search...'"
        class="search-input"
        @input="onInput"
        @keyup.enter="emit('search')"
      />
    </div>
    <div class="actions-slot">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;
  flex-wrap: wrap;
}
.search-box {
  flex: 1;
  min-width: 240px;
  max-width: 400px;
}
.search-input {
  width: 100%;
  padding: 0.5rem 0.875rem;
  background-color: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: 0.875rem;
  outline: none;
  transition: border-color 0.2s;
}
.search-input:focus {
  border-color: var(--accent-primary);
}
.actions-slot {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
</style>
