<script setup lang="ts">
const { user, logout, isEditor, isModerator } = useAuth();
const route = useRoute();
const isSidebarOpen = ref(true);

const navGroups = computed(() => [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', path: '/' },
    ]
  },
  {
    title: 'Content CMS',
    visible: isEditor.value,
    items: [
      { label: 'News Articles', path: '/news' },
      { label: 'Breaking News', path: '/news/breaking' },
      { label: 'Podcasts', path: '/podcasts' },
      { label: 'Audio Tracks', path: '/audio' },
      { label: 'Radio Stations', path: '/radio' },
      { label: 'Books Catalog', path: '/books' },
    ]
  },
  {
    title: 'Media & Operations',
    items: [
      { label: 'Media Library', path: '/media' },
      { label: 'Processing Jobs', path: '/media/jobs' },
    ]
  },
  {
    title: 'People & Governance',
    items: [
      { label: 'User Directory', path: '/users' },
      { label: 'Creator Verification', path: '/creators' },
      { label: 'Moderation Reports', path: '/moderation', visible: isModerator.value },
      { label: 'Comments Moderation', path: '/comments', visible: isModerator.value },
    ]
  },
  {
    title: 'Business & Monetization',
    items: [
      { label: 'Subscriptions', path: '/subscriptions' },
      { label: 'Payments', path: '/payments' },
      { label: 'Creator Payouts', path: '/payouts' },
      { label: 'Platform Analytics', path: '/analytics' },
    ]
  },
  {
    title: 'Developer Platform',
    items: [
      { label: 'Applications & API', path: '/developers' },
    ]
  },
  {
    title: 'System & Security',
    items: [
      { label: 'Background Jobs', path: '/system/jobs' },
      { label: 'System Health', path: '/system/health' },
      { label: 'Audit Trail', path: '/system/audit' },
      { label: 'Settings', path: '/settings' },
    ]
  }
]);

const isActive = (path: string) => {
  if (path === '/') return route.path === '/';
  return route.path.startsWith(path);
};
</script>

<template>
  <div class="admin-layout">
    <!-- Sidebar -->
    <aside :class="['sidebar', { collapsed: !isSidebarOpen }]">
      <div class="sidebar-brand">
        <NuxtLink to="/" class="brand-link">
          <span class="brand-badge">W1</span>
          <span v-if="isSidebarOpen" class="brand-name">CMS Platform</span>
        </NuxtLink>
      </div>

      <nav class="sidebar-nav">
        <template v-for="group in navGroups" :key="group.title">
          <div v-if="group.visible !== false" class="nav-group">
            <div v-if="isSidebarOpen" class="nav-group-title">{{ group.title }}</div>
            <ul class="nav-list">
              <template v-for="item in group.items" :key="item.path">
                <li v-if="item.visible !== false">
                  <NuxtLink
                    :to="item.path"
                    :class="['nav-link', { active: isActive(item.path) }]"
                  >
                    <span class="nav-label">{{ item.label }}</span>
                  </NuxtLink>
                </li>
              </template>
            </ul>
          </div>
        </template>
      </nav>

      <div class="sidebar-footer">
        <div class="user-info" v-if="isSidebarOpen && user">
          <div class="user-name">{{ user.displayName || user.username }}</div>
          <div class="user-role">{{ user.role }}</div>
        </div>
        <button class="logout-btn" title="Sign Out" @click="logout">
          Logout
        </button>
      </div>
    </aside>

    <!-- Main Content Area -->
    <div class="main-wrapper">
      <!-- Top Masthead Header -->
      <header class="top-header">
        <div class="header-left">
          <button class="toggle-btn" @click="isSidebarOpen = !isSidebarOpen">
            ☰
          </button>
          <div class="breadcrumbs">
            <span class="crumb-root">W1 Administration</span>
            <span class="crumb-separator">/</span>
            <span class="crumb-active">{{ route.name || route.path }}</span>
          </div>
        </div>
        <div class="header-right">
          <NuxtLink to="/system/health" class="health-indicator" title="System Health">
            <span class="status-dot"></span>
            <span>API Online</span>
          </NuxtLink>
        </div>
      </header>

      <main class="page-content">
        <slot />
      </main>
    </div>
  </div>
</template>

<style scoped>
.admin-layout {
  display: flex;
  min-height: 100vh;
  background-color: var(--bg-primary);
}

.sidebar {
  width: 260px;
  background-color: var(--bg-secondary);
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  transition: width 0.2s ease;
}
.sidebar.collapsed {
  width: 68px;
}

.sidebar-brand {
  height: 60px;
  padding: 0 1.25rem;
  display: flex;
  align-items: center;
  border-bottom: 1px solid var(--border-color);
}
.brand-link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.brand-badge {
  background-color: var(--accent-primary);
  color: #fff;
  font-weight: 800;
  font-size: 0.9rem;
  padding: 0.2rem 0.5rem;
  border-radius: var(--radius-sm);
  letter-spacing: 0.05em;
}
.brand-name {
  font-weight: 700;
  font-size: 1rem;
  color: var(--text-primary);
  white-space: nowrap;
}

.sidebar-nav {
  flex: 1;
  overflow-y: auto;
  padding: 1rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.nav-group-title {
  font-size: 0.6875rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  font-weight: 600;
  padding: 0 0.5rem 0.4rem;
}
.nav-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.nav-link {
  display: flex;
  align-items: center;
  padding: 0.45rem 0.75rem;
  border-radius: var(--radius-sm);
  font-size: 0.8125rem;
  color: var(--text-secondary);
  transition: all 0.15s ease;
  white-space: nowrap;
}
.nav-link:hover {
  background-color: var(--bg-hover);
  color: var(--text-primary);
}
.nav-link.active {
  background-color: var(--bg-tertiary);
  color: var(--accent-primary);
  font-weight: 600;
}

.sidebar-footer {
  padding: 0.875rem 1rem;
  border-top: 1px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.user-name {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--text-primary);
}
.user-role {
  font-size: 0.6875rem;
  color: var(--text-muted);
}
.logout-btn {
  font-size: 0.75rem;
  padding: 0.3rem 0.6rem;
  background-color: var(--bg-tertiary);
  color: var(--text-secondary);
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-color);
}
.logout-btn:hover {
  background-color: var(--danger-bg);
  color: var(--danger);
}

.main-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.top-header {
  height: 60px;
  background-color: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 1.5rem;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.toggle-btn {
  color: var(--text-secondary);
  font-size: 1.25rem;
}
.toggle-btn:hover {
  color: var(--text-primary);
}
.breadcrumbs {
  font-size: 0.8125rem;
  color: var(--text-muted);
  display: flex;
  gap: 0.5rem;
}
.crumb-active {
  color: var(--text-primary);
  font-weight: 500;
  text-transform: capitalize;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.health-indicator {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.75rem;
  color: var(--success);
  background-color: var(--success-bg);
  padding: 0.25rem 0.6rem;
  border-radius: var(--radius-sm);
}
.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--success);
}

.page-content {
  flex: 1;
  padding: 1.5rem;
  overflow-y: auto;
}
</style>
