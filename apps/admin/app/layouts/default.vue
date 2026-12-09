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
    title: 'Websites',
    visible: isEditor.value,
    items: [
      { label: 'DIRACO Website', path: '/sites/diraco' },
      { label: 'All Websites', path: '/sites', exact: true },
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

const isActive = (path: string, exact = false) => {
  if (path === '/' || exact) return route.path === path;
  return route.path.startsWith(path);
};

const documentTitle = computed(() => {
  if (route.path === '/') return 'Dashboard';
  const segment = route.path.split('/').filter(Boolean).pop() || 'CMS';
  return segment.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
});

useHead({
  title: documentTitle,
});
</script>

<template>
  <div class="admin-layout">
    <!-- Sidebar -->
    <aside :class="['sidebar', { collapsed: !isSidebarOpen }]">
      <div class="sidebar-brand">
        <NuxtLink to="/" class="brand-link">
          <span class="brand-badge">AD</span>
          <span v-if="isSidebarOpen" class="brand-name">ArabicDiraco CMS</span>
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
                    :class="['nav-link', { active: isActive(item.path, 'exact' in item && item.exact) }]"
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
            <span class="crumb-root">Arabic Diraco Administration</span>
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
  background-color: var(--background);
}

.sidebar {
  width: 260px;
  background-color: var(--sidebar);
  color: var(--sidebar-foreground);
  border-right: 1px solid var(--sidebar-border);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  transition: width 0.2s ease;
}
.sidebar.collapsed {
  width: 68px;
}

.sidebar-brand {
  height: 56px;
  padding: 0 1rem;
  display: flex;
  align-items: center;
  border-bottom: 1px solid var(--sidebar-border);
}
.brand-link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.brand-badge {
  background-color: var(--sidebar-primary);
  color: var(--sidebar-primary-foreground);
  font-weight: 700;
  font-size: 0.75rem;
  padding: 0.3rem 0.5rem;
  border-radius: var(--radius-sm);
  letter-spacing: 0.04em;
}
.brand-name {
  font-weight: 600;
  font-size: 0.875rem;
  color: var(--sidebar-foreground);
  white-space: nowrap;
}

.sidebar-nav {
  flex: 1;
  overflow-y: auto;
  padding: 0.75rem 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.nav-group-title {
  font-size: 0.6875rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted-foreground);
  font-weight: 600;
  padding: 0 0.5rem 0.35rem;
}
.nav-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}
.nav-link {
  display: flex;
  align-items: center;
  padding: 0.4rem 0.65rem;
  border-radius: var(--radius-md);
  font-size: 0.8125rem;
  color: var(--sidebar-foreground);
  transition: background-color 0.15s ease, color 0.15s ease;
  white-space: nowrap;
}
.nav-link:hover {
  background-color: var(--sidebar-accent);
  color: var(--sidebar-accent-foreground);
}
.nav-link.active {
  background-color: var(--sidebar-accent);
  color: var(--sidebar-accent-foreground);
  font-weight: 600;
}

.sidebar-footer {
  padding: 0.75rem;
  border-top: 1px solid var(--sidebar-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.user-name {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--sidebar-foreground);
}
.user-role {
  font-size: 0.6875rem;
  color: var(--muted-foreground);
}
.logout-btn {
  font-size: 0.75rem;
  height: 2rem;
  padding: 0 0.65rem;
  background-color: transparent;
  color: var(--sidebar-foreground);
  border-radius: var(--radius-md);
  border: 1px solid var(--sidebar-border);
}
.logout-btn:hover {
  background-color: var(--destructive);
  color: var(--primary-foreground);
  border-color: transparent;
}

.main-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background-color: var(--background);
}

.top-header {
  height: 56px;
  background-color: var(--background);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 1.25rem;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.toggle-btn {
  color: var(--muted-foreground);
  font-size: 1.125rem;
  width: 2rem;
  height: 2rem;
  border-radius: var(--radius-md);
}
.toggle-btn:hover {
  background-color: var(--accent);
  color: var(--accent-foreground);
}
.breadcrumbs {
  font-size: 0.8125rem;
  color: var(--muted-foreground);
  display: flex;
  gap: 0.5rem;
}
.crumb-active {
  color: var(--foreground);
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
  font-weight: 500;
  color: var(--success);
  background-color: var(--success-bg);
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
  border: 1px solid color-mix(in oklch, var(--success) 20%, transparent);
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
