<script setup lang="ts">
const client = useArabicDiracoClient();
const breakingNews = ref<any[]>([]);
const headline = ref('');
const priority = ref(1);

const loadBreaking = async () => {
  try {
    const res = await client.getBreakingNews(10);
    breakingNews.value = res;
  } catch {}
};

onMounted(loadBreaking);
</script>

<template>
  <div class="breaking-page">
    <div class="page-header">
      <div>
        <h1 class="page-title">Breaking News Ticker Management</h1>
        <p class="page-desc">Configure top broadcast alerts and urgent news bulletins</p>
      </div>
    </div>

    <div class="card">
      <h2 class="card-title">Active Breaking Headlines</h2>
      <div class="headlines-list">
        <div v-for="item in breakingNews" :key="item.id" class="headline-item">
          <span class="badge-breaking">BREAKING</span>
          <span class="headline-text">{{ item.title }}</span>
          <span class="headline-date">{{ new Date(item.publishedAtUtc || item.createdAtUtc).toLocaleTimeString() }}</span>
        </div>
        <div v-if="breakingNews.length === 0" class="empty-state">
          No active breaking news items currently broadcast.
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.breaking-page { display: flex; flex-direction: column; gap: 1.5rem; }
.page-title { font-size: 1.5rem; font-weight: 700; color: var(--text-primary); }
.page-desc { font-size: 0.875rem; color: var(--text-muted); }
.card { background-color: var(--bg-card); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 1.25rem; }
.card-title { font-size: 1rem; font-weight: 600; margin-bottom: 1rem; color: var(--text-primary); }
.headlines-list { display: flex; flex-direction: column; gap: 0.75rem; }
.headline-item { display: flex; align-items: center; gap: 0.75rem; padding: 0.5rem 0; border-bottom: 1px solid var(--border-color); font-size: 0.875rem; }
.badge-breaking { background-color: var(--danger); color: var(--primary-foreground); font-size: 0.6875rem; font-weight: 700; padding: 0.2rem 0.4rem; border-radius: var(--radius-sm); }
.headline-text { flex: 1; color: var(--text-primary); }
.headline-date { font-size: 0.75rem; color: var(--text-muted); }
.empty-state { text-align: center; padding: 2rem 0; color: var(--text-muted); font-size: 0.875rem; }
</style>
