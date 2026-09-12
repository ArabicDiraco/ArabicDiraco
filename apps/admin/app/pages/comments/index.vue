<script setup lang="ts">
const comments = ref<any[]>([]);
</script>

<template>
  <div class="page-container">
    <div class="page-header">
      <div>
        <h1 class="page-title">Community Comments Moderation</h1>
        <p class="page-desc">Inspect reported user discussions, hide abusive comments, and restore threads</p>
      </div>
    </div>
    <div class="table-container">
      <table class="data-table">
        <thead>
          <tr>
            <th>Comment Content</th>
            <th>Author</th>
            <th>Target</th>
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in comments" :key="c.id">
            <td>{{ c.content }}</td>
            <td>{{ c.authorName }}</td>
            <td>{{ c.targetTitle }}</td>
            <td>{{ new Date(c.createdAtUtc).toLocaleDateString() }}</td>
          </tr>
          <tr v-if="comments.length === 0">
            <td colspan="4" class="empty-cell">No reported community comments require action.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.page-container { display: flex; flex-direction: column; gap: 1.25rem; }
.page-title { font-size: 1.5rem; font-weight: 700; color: var(--text-primary); }
.page-desc { font-size: 0.875rem; color: var(--text-muted); }
.table-container { background-color: var(--bg-card); border: 1px solid var(--border-color); border-radius: var(--radius-md); overflow: hidden; }
.data-table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
th { text-align: left; padding: 0.75rem 1.25rem; font-size: 0.75rem; text-transform: uppercase; color: var(--text-muted); border-bottom: 1px solid var(--border-color); background-color: var(--bg-secondary); }
td { padding: 0.875rem 1.25rem; border-bottom: 1px solid var(--border-color); color: var(--text-secondary); }
.empty-cell { text-align: center; padding: 3rem 0; color: var(--text-muted); }
</style>
