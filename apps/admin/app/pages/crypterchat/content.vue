<script setup lang="ts">
import { Newspaper, Plus, RefreshCw, Trash2 } from 'lucide-vue-next';

useHead({ title: 'CrypterChat Blog & Case Studies' });

interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  bodyMarkdown: string;
  tag: string;
  author: string;
  date: string;
  thumbColor: 'bt-blue' | 'bt-green' | 'bt-amber';
}

interface CaseStudy {
  id: string;
  name: string;
  title: string;
  body: string;
  isQuote: boolean;
  linkText: string;
}

const { problem } = useCrypterChat();
const tab = ref<'blog' | 'cases'>('blog');
const posts = ref<BlogPost[]>([]);
const cases = ref<CaseStudy[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const showNewBlog = ref(false);
const blogForm = ref({
  title: '',
  tag: 'Release',
  author: 'CrypterChat Core Team',
  thumbColor: 'bt-blue' as 'bt-blue' | 'bt-green' | 'bt-amber',
  excerpt: '',
  bodyMarkdown: '',
});

const showNewCase = ref(false);
const caseForm = ref({
  name: '',
  title: '',
  body: '',
  isQuote: false,
  linkText: 'Read case study',
});

async function load() {
  loading.value = true;
  try {
    const [bRes, cRes] = await Promise.all([
      $fetch<{ posts: BlogPost[] }>('/api/crypterchat/blog'),
      $fetch<{ items: CaseStudy[] }>('/api/crypterchat/case-studies'),
    ]);
    posts.value = bRes.posts;
    cases.value = cRes.items;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function createBlog() {
  try {
    await $fetch('/api/crypterchat/blog', { method: 'POST', body: blogForm.value });
    showNewBlog.value = false;
    blogForm.value = { title: '', tag: 'Release', author: 'CrypterChat Core Team', thumbColor: 'bt-blue', excerpt: '', bodyMarkdown: '' };
    notice.value = 'Published blog article.';
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function deleteBlog(slug: string) {
  try {
    await $fetch(`/api/crypterchat/blog/${slug}`, { method: 'DELETE' });
    notice.value = 'Deleted blog article.';
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function createCase() {
  try {
    await $fetch('/api/crypterchat/case-studies', { method: 'POST', body: caseForm.value });
    showNewCase.value = false;
    caseForm.value = { name: '', title: '', body: '', isQuote: false, linkText: 'Read case study' };
    notice.value = 'Added case study card to homepage.';
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function deleteCase(id: string) {
  try {
    await $fetch(`/api/crypterchat/case-studies/${id}`, { method: 'DELETE' });
    notice.value = 'Deleted case study.';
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
        <h1 class="cms-title"><Newspaper :size="22" /> CrypterChat Blog &amp; Case Studies</h1>
        <p class="cms-desc">Create and manage CrypterChat /blog articles and "Who uses CrypterChat" homepage case study cards.</p>
      </div>
      <div style="display: flex; gap: 0.5rem;">
        <button v-if="tab === 'blog'" type="button" class="btn btn-primary" @click="showNewBlog = !showNewBlog">
          <Plus :size="15" /> New Blog Post
        </button>
        <button v-else type="button" class="btn btn-primary" @click="showNewCase = !showNewCase">
          <Plus :size="15" /> New Case Study
        </button>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
          <RefreshCw :size="15" /> Refresh
        </button>
      </div>
    </div>

    <div class="cc-tabs">
      <button type="button" :class="['cc-tab', { active: tab === 'blog' }]" @click="tab = 'blog'">
        Blog Posts ({{ posts.length }})
      </button>
      <button type="button" :class="['cc-tab', { active: tab === 'cases' }]" @click="tab = 'cases'">
        Case Studies ({{ cases.length }})
      </button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <!-- BLOG TAB -->
    <template v-if="tab === 'blog'">
      <div v-if="showNewBlog" class="cms-card" style="margin-bottom: 1rem; display: grid; gap: 0.75rem;">
        <h3 style="margin: 0;">New Blog Post</h3>
        <input v-model="blogForm.title" class="form-input" placeholder="Article title" />
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem;">
          <input v-model="blogForm.tag" class="form-input" placeholder="Tag (Release, Security, Tutorial)" />
          <input v-model="blogForm.author" class="form-input" placeholder="Author" />
          <select v-model="blogForm.thumbColor" class="form-input">
            <option value="bt-blue">Blue Gradient</option>
            <option value="bt-green">Green Gradient</option>
            <option value="bt-amber">Amber Gradient</option>
          </select>
        </div>
        <input v-model="blogForm.excerpt" class="form-input" placeholder="Short excerpt" />
        <textarea v-model="blogForm.bodyMarkdown" class="form-input" rows="5" placeholder="Markdown article body..." />
        <div>
          <button type="button" class="btn btn-primary" @click="createBlog">Publish Article</button>
        </div>
      </div>

      <div style="display: grid; gap: 0.85rem;">
        <article v-for="p in posts" :key="p.id" class="cms-card" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem;">
          <div>
            <strong>{{ p.title }}</strong>
            <div class="cms-muted" style="font-size: 0.82rem;">{{ p.tag }} · {{ p.author }} · /blog/{{ p.slug }}</div>
            <p class="cms-muted" style="margin: 0.4rem 0 0; font-size: 0.88rem;">{{ p.excerpt }}</p>
          </div>
          <button type="button" class="cms-icon-btn" title="Delete post" @click="deleteBlog(p.slug)">
            <Trash2 :size="16" />
          </button>
        </article>
      </div>
    </template>

    <!-- CASE STUDIES TAB -->
    <template v-else>
      <div v-if="showNewCase" class="cms-card" style="margin-bottom: 1rem; display: grid; gap: 0.75rem;">
        <h3 style="margin: 0;">New Case Study Card</h3>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.75rem;">
          <input v-model="caseForm.name" class="form-input" placeholder="Organization / Badge Name" />
          <input v-model="caseForm.title" class="form-input" placeholder="Headline" />
          <input v-model="caseForm.linkText" class="form-input" placeholder="Link label" />
        </div>
        <textarea v-model="caseForm.body" class="form-input" rows="3" placeholder="Summary or quote..." />
        <label><input v-model="caseForm.isQuote" type="checkbox" /> Render as italic quote</label>
        <div>
          <button type="button" class="btn btn-primary" @click="createCase">Save Case Study</button>
        </div>
      </div>

      <div style="display: grid; gap: 0.85rem;">
        <article v-for="c in cases" :key="c.id" class="cms-card" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem;">
          <div>
            <strong>{{ c.name }} — {{ c.title }}</strong>
            <div class="cms-muted" style="font-size: 0.82rem;">/Who/document/{{ c.id }}</div>
            <p class="cms-muted" style="margin: 0.4rem 0 0; font-size: 0.88rem;">{{ c.body }}</p>
          </div>
          <button type="button" class="cms-icon-btn" title="Delete case study" @click="deleteCase(c.id)">
            <Trash2 :size="16" />
          </button>
        </article>
      </div>
    </template>
  </div>
</template>

<style scoped>
.cc-tabs { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
.cc-tab { border: 1px solid var(--color-border, #e5e7eb); background: #fff; padding: 0.5rem 1rem; border-radius: 999px; font-weight: 600; font-size: 0.86rem; cursor: pointer; }
.cc-tab.active { background: #111827; color: #fff; border-color: #111827; }
</style>
