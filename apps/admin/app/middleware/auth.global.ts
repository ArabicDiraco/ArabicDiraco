export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/login') {
    return;
  }

  const { isAuthenticated, fetchSession } = useAuth();

  if (!isAuthenticated.value) {
    const session = await fetchSession();
    if (!session) {
      return navigateTo(`/login?redirect=${encodeURIComponent(to.fullPath)}`);
    }
  }
});
