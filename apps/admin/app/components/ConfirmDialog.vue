<script setup lang="ts">
const props = defineProps<{
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}>();

const emit = defineEmits<{
  (e: 'confirm'): void;
  (e: 'cancel'): void;
}>();
useLayer(() => props.isOpen, () => emit('cancel'));

/** The safe answer has the focus, so Enter by accident does nothing. */
const cancel = ref<HTMLButtonElement | null>(null);
watch(() => props.isOpen, async (open) => {
  if (!open) return;
  await nextTick();
  cancel.value?.focus();
});
const titleId = useId();
</script>

<template>
  <div v-if="isOpen" class="modal-overlay" @click.self="emit('cancel')">
    <div class="modal-card" role="alertdialog" aria-modal="true" :aria-labelledby="titleId">
      <h3 :id="titleId" class="modal-title">{{ title }}</h3>
      <p class="modal-message">{{ message }}</p>
      <div class="modal-actions">
        <button ref="cancel" class="btn btn-secondary" @click="emit('cancel')">Cancel</button>
        <button :class="['btn', danger ? 'btn-danger' : 'btn-primary']" @click="emit('confirm')">
          {{ confirmLabel || 'Confirm' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  backdrop-filter: blur(2px);
}
.modal-card {
  background-color: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  padding: 1.5rem;
  max-width: 440px;
  width: 90%;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);
}
.modal-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 0.5rem;
}
.modal-message {
  font-size: 0.875rem;
  color: var(--text-secondary);
  line-height: 1.4;
  margin-bottom: 1.5rem;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}
.btn {
  padding: 0.5rem 1rem;
  border-radius: var(--radius-md);
  font-size: 0.875rem;
  font-weight: 500;
  transition: all 0.2s;
}
.btn-secondary {
  background-color: var(--bg-tertiary);
  color: var(--text-primary);
  border: 1px solid var(--border-color);
}
.btn-secondary:hover {
  background-color: var(--bg-hover);
}
.btn-primary {
  background-color: var(--accent-primary);
  color: var(--primary-foreground);
}
.btn-primary:hover {
  background-color: var(--accent-hover);
}
.btn-danger {
  background-color: var(--danger);
  color: var(--primary-foreground);
}
.btn-danger:hover {
  opacity: 0.9;
}
</style>
