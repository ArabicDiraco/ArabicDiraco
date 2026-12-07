<script setup lang="ts">
/** Image address with a preview. */
const url = defineModel<string | null | undefined>({ required: true });
defineProps<{ label: string; hint?: string; id: string }>();
</script>

<template>
  <div class="site-field">
    <label class="site-label" :for="id">{{ label }}</label>
    <input :id="id" v-model="url" type="url" class="form-input" placeholder="https://…" />
    <span v-if="hint" class="site-hint">{{ hint }}</span>
    <img v-if="url" :src="url" alt="" class="site-preview" />
  </div>
</template>
