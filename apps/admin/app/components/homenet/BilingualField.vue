<script setup lang="ts">
import type { Bilingual } from '~/composables/useHomeNet';

/** The same text in English and Arabic, next to each other. */
defineProps<{ modelValue: Bilingual; label: string; max?: number; own?: Bilingual }>();
const emit = defineEmits<{ (e: 'update:modelValue', value: Bilingual): void }>();
</script>

<template>
  <div class="bf">
    <label v-for="l in ['en', 'ar'] as const" :key="l" class="cms-field">
      <span class="cms-label">{{ label }} ({{ l === 'en' ? 'English' : 'Arabic' }})</span>
      <input
        class="form-input"
        :value="modelValue[l]"
        :maxlength="max"
        :dir="l === 'ar' ? 'rtl' : 'ltr'"
        :lang="l"
        :placeholder="own?.[l]"
        @input="emit('update:modelValue', { ...modelValue, [l]: ($event.target as HTMLInputElement).value })"
      />
    </label>
  </div>
</template>

<style scoped>
.bf { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.75rem; }
</style>
