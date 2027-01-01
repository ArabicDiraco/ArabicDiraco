<script setup lang="ts">
import { MessageSquare, Plus, RefreshCw, Trash2 } from 'lucide-vue-next';

useHead({ title: 'CrypterChat Community' });

interface CommunityPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  authorName: string;
  date: string;
  views: number;
  likes: number;
  tags: string[];
  pinned?: boolean;
  comments: Array<{ id: string; authorName: string; date: string; body: string }>;
}

const { problem } = useCrypterChat();
const posts = ref<CommunityPost[]>([]);
const loading = ref(true);
const error = ref('');
const notice = ref('');

const showNew = ref(false);
const title = ref('');
const tag = ref('announcements');
const bodyMarkdown = ref('');
const pinned = ref(true);

async function load() {
  loading.value = true;
  try {
    const res = await $fetch<{ posts: CommunityPost[] }>('/api/crypterchat/community');
    posts.value = res.posts;
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

async function publish() {
  try {
    await $fetch('/api/crypterchat/community', {
      method: 'POST',
      body: { title: title.value, bodyMarkdown: bodyMarkdown.value, tags: [tag.value], pinned: pinned.value },
    });
    title.value = '';
    bodyMarkdown.value = '';
    showNew.value = false;
    notice.value = 'Published official community discussion.';
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function deletePost(p: CommunityPost) {
  try {
    await $fetch(`/api/crypterchat/community/${p.slug}`, { method: 'DELETE' });
    notice.value = `Deleted "${p.title}".`;
    await load();
  } catch (e) {
    error.value = problem(e);
  }
}

async function deleteComment(slug: string, commentId: string) {
  try {
    await $fetch(`/api/crypterchat/community/${slug}`, {
      method: 'POST',
      body: { action: 'deleteComment', commentId },
    });
    notice.value = 'Removed reply.';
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
        <h1 class="cms-title"><MessageSquare :size="22" /> CrypterChat Community Moderation</h1>
        <p class="cms-desc">Publish official announcements and moderate discussions &amp; replies on /community.</p>
      </div>
      <div style="display: flex; gap: 0.5rem;">
        <button type="button" class="btn btn-primary" @click="showNew = !showNew">
          <Plus :size="15" /> New Announcement
        </button>
        <button type="button" class="btn btn-secondary" :disabled="loading" @click="load">
          <RefreshCw :size="15" /> Refresh
        </button>
      </div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <div v-if="showNew" class="cms-card" style="margin-bottom: 1rem; display: grid; gap: 0.75rem;">
      <h3 style="margin: 0;">Publish Official Discussion</h3>
      <input v-model="title" class="form-input" placeholder="Discussion title" />
      <div style="display: flex; gap: 1rem; align-items: center; flex-wrap: wrap;">
        <select v-model="tag" class="form-input" style="max-width: 200px;">
          <option value="announcements">announcements</option>
          <option value="security">security</option>
          <option value="protocols">protocols</option>
          <option value="chatscan">chatscan</option>
          <option value="e2ee">e2ee</option>
        </select>
        <label><input v-model="pinned" type="checkbox" /> Pin to top</label>
      </div>
      <textarea v-model="bodyMarkdown" class="form-input" rows="4" placeholder="Markdown content..." />
      <div>
        <button type="button" class="btn btn-primary" @click="publish">Publish</button>
      </div>
    </div>

    <div style="display: grid; gap: 0.9rem;">
      <article v-for="p in posts" :key="p.id" class="cms-card" style="display: grid; gap: 0.65rem;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem;">
          <div>
            <strong>{{ p.title }}</strong>
            <span v-for="t in p.tags" :key="t" class="cc-chip">#{{ t }}</span>
            <div class="cms-muted" style="font-size: 0.82rem;">
              {{ p.authorName }} · {{ p.date }} · {{ p.views }} views · {{ p.likes }} likes · {{ p.comments.length }} replies
            </div>
          </div>
          <button type="button" class="cms-icon-btn" title="Delete discussion" @click="deletePost(p)">
            <Trash2 :size="16" />
          </button>
        </div>
        <p class="cms-muted" style="margin: 0; font-size: 0.88rem;">{{ p.excerpt }}</p>

        <div v-if="p.comments.length" style="border-top: 1px solid var(--color-border, #e5e7eb); padding-top: 0.6rem; display: grid; gap: 0.45rem;">
          <div v-for="c in p.comments" :key="c.id" style="display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; font-size: 0.84rem;">
            <span><strong>{{ c.authorName }}:</strong> {{ c.body }}</span>
            <button type="button" class="cms-icon-btn" title="Delete reply" @click="deleteComment(p.slug, c.id)">
              <Trash2 :size="14" />
            </button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.cc-chip { display: inline-block; margin-left: 0.4rem; padding: 0.14rem 0.5rem; border-radius: 999px; background: #eff6ff; color: #1d4ed8; font-size: 0.72rem; font-weight: 700; }
</style>
