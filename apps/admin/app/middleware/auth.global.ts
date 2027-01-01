/** Shows that something doesn't answer, instead of acting as if nobody is signed in or nothing is installed. */
const broken = (err: any) =>
  createError({ statusCode: 503, message: err?.data?.error || (err?.status === 503 && err.message) || 'Admin can’t reach its servers right now. Try again in a moment.', fatal: true });

export default defineNuxtRouteMiddleware(async (to) => {
  const { user, isAuthenticated, isAdmin, fetchSession } = useAuth();
  const setup = import.meta.server ? useRequestEvent()!.context.admin.setup : () => $fetch<{ installed: boolean }>('/api/setup/status');
  const isInstalled = async () => {
    try {
      return (await setup()).installed;
    } catch (err) {
      throw broken(err);
    }
  };

  if (to.path === '/install') return (await isInstalled()) ? navigateTo('/login') : undefined;

  if (!isAuthenticated.value) {
    try {
      await fetchSession();
    } catch (err) {
      throw broken(err);
    }
  }
  if (to.path === '/login') return isAuthenticated.value ? navigateTo(safePath(to.query.redirect), { replace: true }) : undefined;
  if (!isAuthenticated.value) {
    if (!user.value && !(await isInstalled())) return navigateTo('/install');
    return navigateTo(`/login?redirect=${encodeURIComponent(to.fullPath)}`);
  }

  // HomeNet refuses these requests from anyone else as well. So does the Telebey site.
  if (/^\/(?:homenet|telebey)(\/|$)/.test(to.path) && !isAdmin.value) return navigateTo('/');
});
