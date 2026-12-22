<script setup lang="ts">
import { Newspaper, Pencil, Plus, Trash2 } from 'lucide-vue-next';

useHead({ title: 'HomeNet News' });

const TEXTS = ['title', 'category', 'author', 'summary', 'body'] as const;
type TextField = (typeof TEXTS)[number];
type Article = Record<TextField, string> & { id: string; imageUrl: string; publishedAt: string; ar: Partial<Record<TextField, string>> };

const { photo, problem } = useHomeNet();
const articles = ref<Article[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const today = () => new Date().toISOString().slice(0, 10);
const blank = () => ({
  title: '', category: 'Market Insights', author: 'HomeNet Research Desk', summary: '', body: '', date: today(), photo: [] as string[],
  ar: { title: '', category: '', author: '', summary: '', body: '' } as Record<TextField, string>,
});
const form = ref(blank());
const editing = ref<Article | null>(null);
const open = ref(false);
const saving = ref(false);
const uploading = ref(false);
const formError = ref('');
const toDelete = ref<Article | null>(null);

async function load() {
  try {
    articles.value = (await $fetch<{ items: Article[] }>('/api/homenet/news', { query: { all: '1' } })).items;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

function start(a: Article | null) {
  editing.value = a;
  form.value = a
    ? {
        title: a.title, category: a.category, author: a.author, summary: a.summary, body: a.body,
        date: a.publishedAt.slice(0, 10), photo: a.imageUrl ? [a.imageUrl] : [],
        ar: Object.fromEntries(TEXTS.map((k) => [k, a.ar[k] ?? ''])) as Record<TextField, string>,
      }
    : blank();
  formError.value = '';
  open.value = true;
}

async function save() {
  saving.value = true;
  formError.value = '';
  const { photo: photos, date, ...rest } = form.value;
  const sameDay = editing.value ? editing.value.publishedAt.startsWith(date) : date === today();
  const body = { ...rest, imageUrl: photos[0] ?? '', ...(sameDay ? {} : { publishedAt: date }) };
  try {
    if (editing.value) await $fetch(`/api/homenet/news/${editing.value.id}`, { method: 'PATCH', body });
    else await $fetch('/api/homenet/news', { method: 'POST', body });
    notice.value = `“${rest.title}” is saved.`;
    open.value = false;
    await load();
  } catch (e) {
    formError.value = problem(e);
  } finally {
    saving.value = false;
  }
}

async function remove() {
  const a = toDelete.value;
  toDelete.value = null;
  if (!a) return;
  try {
    await $fetch(`/api/homenet/news/${a.id}`, { method: 'DELETE' });
    notice.value = `“${a.title}” is deleted.`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Newspaper :size="22" /> HomeNet News</h1>
        <p class="cms-desc">Guides and market news on HomeNet, in English and Arabic.</p>
      </div>
      <button type="button" class="btn btn-primary" @click="start(null)"><Plus :size="15" /> New article</button>
    </div>
    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <div class="cms-table-wrap">
      <table class="cms-table">
        <thead><tr><th>Article</th><th>Category</th><th>Author</th><th>Date</th><th></th></tr></thead>
        <tbody>
          <tr v-if="loading"><td colspan="5" class="cms-muted">Loading…</td></tr>
          <tr v-else-if="!articles.length"><td colspan="5" class="cms-muted">No articles yet.</td></tr>
          <tr v-for="a in articles" :key="a.id">
            <td><div class="hw-cell"><img :src="photo(a.imageUrl)" alt="" /><div><strong>{{ a.title }}</strong><div class="cms-muted">{{ a.summary }}</div></div></div></td>
            <td>{{ a.category }}</td>
            <td>{{ a.author }}</td>
            <td class="hw-date">{{ a.publishedAt.slice(0, 10) }}</td>
            <td class="hw-date">
              <button type="button" class="cms-icon-btn" :aria-label="`Edit ${a.title}`" title="Edit" @click="start(a)"><Pencil :size="16" /></button>
              <button type="button" class="cms-icon-btn" :aria-label="`Delete ${a.title}`" title="Delete" @click="toDelete = a"><Trash2 :size="16" /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppModal :open="open" size="lg" :title="editing ? 'Edit article' : 'New article'" :busy="saving || uploading" @close="open = false">
      <form id="hw-form" class="cms-form" @submit.prevent="save">
        <label class="cms-field w-full"><span class="cms-label">Title <span class="req">*</span></span><input v-model="form.title" required maxlength="160" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Category</span><input v-model="form.category" maxlength="60" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Author</span><input v-model="form.author" maxlength="80" class="form-input" /></label>
        <label class="cms-field w-third"><span class="cms-label">Date</span><input v-model="form.date" type="date" required class="form-input" /></label>
        <HomenetPhotoField v-model="form.photo" :max="1" label="Picture" class="w-full" @busy="uploading = $event" />
        <label class="cms-field w-full"><span class="cms-label">Summary</span><textarea v-model="form.summary" rows="2" maxlength="600" class="form-input" /></label>
        <label class="cms-field w-full"><span class="cms-label">Text</span><textarea v-model="form.body" rows="8" class="form-input" /></label>
        <fieldset class="cms-group w-full">
          <legend class="cms-label">Arabic page</legend>
          <span class="cms-hint">Empty fields show the text above.</span>
          <div class="cms-form">
            <label class="cms-field w-full"><span class="cms-label">Title</span><input v-model="form.ar.title" dir="rtl" lang="ar" class="form-input" /></label>
            <label class="cms-field w-half"><span class="cms-label">Category</span><input v-model="form.ar.category" dir="rtl" lang="ar" class="form-input" /></label>
            <label class="cms-field w-half"><span class="cms-label">Author</span><input v-model="form.ar.author" dir="rtl" lang="ar" class="form-input" /></label>
            <label class="cms-field w-full"><span class="cms-label">Summary</span><textarea v-model="form.ar.summary" dir="rtl" lang="ar" rows="2" class="form-input" /></label>
            <label class="cms-field w-full"><span class="cms-label">Text</span><textarea v-model="form.ar.body" dir="rtl" lang="ar" rows="8" class="form-input" /></label>
          </div>
        </fieldset>
      </form>
      <template #footer>
        <span v-if="formError" class="cms-field-error hw-form-error" role="alert">{{ formError }}</span>
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="open = false">Cancel</button>
        <button type="submit" form="hw-form" class="btn btn-primary" :disabled="saving || uploading">{{ saving ? 'Saving…' : 'Save' }}</button>
      </template>
    </AppModal>
    <ConfirmDialog :is-open="!!toDelete" danger title="Delete this article?" :message="`“${toDelete?.title}” is removed for good.`" confirm-label="Delete" @confirm="remove" @cancel="toDelete = null" />
  </div>
</template>

<style scoped>
.hw-cell { display: flex; align-items: center; gap: 0.75rem; min-width: 16rem; }
.hw-cell img { width: 3.5rem; height: 2.5rem; object-fit: cover; border-radius: var(--radius-md); flex: none; }
.hw-date { white-space: nowrap; }
.hw-form-error { margin-right: auto; }
</style>
