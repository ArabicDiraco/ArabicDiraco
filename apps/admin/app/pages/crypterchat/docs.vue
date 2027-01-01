<script setup lang="ts">
import { BookOpen, ExternalLink, RefreshCw, Save } from 'lucide-vue-next';

useHead({ title: 'CrypterChat Documentation' });

interface DocItem {
  id: string;
  slug: string;
  file: string;
  title: string;
  category: string;
  markdown: string;
}

const { site, problem } = useCrypterChat();
const docs = ref<DocItem[]>([]);
const selectedId = ref('1');
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const notice = ref('');

const activeDoc = computed(() => docs.value.find((d) => d.id === selectedId.value) || docs.value[0] || null);

async function load() {
  loading.value = true;
  try {
    const res = await $fetch<{ docs: DocItem[] }>('/api/crypterchat/docs');
    docs.value = res.docs;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function saveDoc() {
  if (!activeDoc.value) return;
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    await $fetch('/api/crypterchat/docs', {
      method: 'PUT',
      body: { id: activeDoc.value.id, markdown: activeDoc.value.markdown },
    });
    notice.value = `Saved ${activeDoc.value.file} (Docu #${activeDoc.value.id}).`;
  } catch (e) {
    error.value = problem(e);
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><BookOpen :size="22" /> CrypterChat Documentation (Docu #1–#9)</h1>
        <p class="cms-desc">Edit the markdown files rendered live on /docs/cc/[id] and /docu.</p>
      </div>
      <div style="display: flex; gap: 0.5rem;">
        <a v-if="activeDoc" :href="`${site}/docs/cc/${activeDoc.id}`" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
          <ExternalLink :size="15" /> View Live
        </a>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
          <RefreshCw :size="15" /> Refresh
        </button>
      </div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <div class="cc-docs-grid">
      <div class="cms-card" style="padding: 0.75rem; display: grid; gap: 0.25rem; align-content: start;">
        <button
          v-for="d in docs"
          :key="d.id"
          type="button"
          :class="['cc-doc-btn', { active: activeDoc?.id === d.id }]"
          @click="selectedId = d.id"
        >
          <span>#{{ d.id }} {{ d.title }}</span>
          <small class="cms-muted">{{ d.file }}</small>
        </button>
      </div>

      <div v-if="activeDoc" class="cms-card" style="display: grid; gap: 0.75rem;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem;">
          <div>
            <strong>{{ activeDoc.title }}</strong>
            <div class="cms-muted" style="font-size: 0.8rem;">static/docu-content/{{ activeDoc.file }}</div>
          </div>
          <button type="button" class="btn btn-primary" :disabled="saving" @click="saveDoc">
            <Save :size="15" /> {{ saving ? 'Saving…' : 'Save Markdown' }}
          </button>
        </div>
        <textarea
          v-model="activeDoc.markdown"
          class="form-input"
          rows="22"
          style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.85rem; line-height: 1.6;"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.cc-docs-grid { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 1rem; align-items: start; }
@media (max-width: 900px) { .cc-docs-grid { grid-template-columns: 1fr; } }
.cc-doc-btn { border: none; background: transparent; text-align: left; padding: 0.6rem 0.75rem; border-radius: 8px; cursor: pointer; display: grid; gap: 0.15rem; font-size: 0.86rem; font-weight: 600; }
.cc-doc-btn:hover { background: #f3f4f6; }
.cc-doc-btn.active { background: #eff6ff; color: #1d4ed8; }
</style>
