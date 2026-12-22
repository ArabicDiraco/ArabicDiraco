export default defineNuxtRouteMiddleware(async (to) => {
  let installed = true;
  try {
    const status = await $fetch<{ installed: boolean }>('/api/setup/status');
    installed = !!status.installed;
  } catch {
    installed = false;
  }

  if (!installed && to.path !== '/install') {
    return navigateTo('/install');
  }

  if (installed && to.path === '/install') {
    return navigateTo('/login');
  }

  if (to.path === '/login' || to.path === '/install') {
    return;
  }

  const { isAuthenticated, isAdmin, fetchSession } = useAuth();

  if (!isAuthenticated.value) {
    const session = await fetchSession();
    if (!session) {
      return navigateTo(`/login?redirect=${encodeURIComponent(to.fullPath)}`);
    }
  }

  // HomeNet refuses these requests from anyone else as well.
  if (/^\/homenet(\/|$)/.test(to.path) && !isAdmin.value) {
    return navigateTo('/');
  }
});
