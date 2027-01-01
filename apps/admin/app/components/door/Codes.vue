<script setup lang="ts">
import { Copy, Download } from 'lucide-vue-next';

/** Shown once: the codes for when somebody loses their phone. */
const props = defineProps<{ codes: string[] }>();
const emit = defineEmits<{ (e: 'done'): void }>();
const saved = ref(false);
const copied = ref(false);
const text = computed(() => `Telebey Admin, recovery codes\nEach works once.\n\n${props.codes.join('\n')}\n`);

async function copy() {
  await navigator.clipboard.writeText(text.value).then(() => (copied.value = saved.value = true)).catch(() => {});
}
function save() {
  const url = URL.createObjectURL(new Blob([text.value], { type: 'text/plain' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'telebey-admin-recovery-codes.txt' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  saved.value = true;
}
</script>

<template>
  <div class="codes">
    <p><strong>Keep these codes somewhere safe.</strong> Each one lets you in once when you can’t use your passkey or app. You see them only now.</p>
    <ul>
      <li v-for="c in codes" :key="c">{{ c }}</li>
    </ul>
    <div class="codes-row">
      <button type="button" class="btn btn-secondary btn-sm" @click="copy"><Copy :size="14" aria-hidden="true" /> {{ copied ? 'Copied' : 'Copy' }}</button>
      <button type="button" class="btn btn-secondary btn-sm" @click="save"><Download :size="14" aria-hidden="true" /> Save as a file</button>
    </div>
    <label class="codes-check"><input v-model="saved" type="checkbox" /> I kept them</label>
    <button type="button" class="btn btn-primary" :disabled="!saved" @click="emit('done')">Go on</button>
  </div>
</template>

<style scoped>
.codes { display: flex; flex-direction: column; gap: 0.75rem; font-size: 0.875rem; }
.codes ul { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: 0.375rem; font-family: var(--font-mono); padding: 0.75rem; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--card); }
.codes-row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.codes-check { display: flex; align-items: center; gap: 0.5rem; }
</style>
