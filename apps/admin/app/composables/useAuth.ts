import type { AdminSession, AdminUser, Door } from '../../shared/types/session';

export type { AdminUser, Door };

/** The API sends the role as the UserRole enum number; the admin works with its name. */
const roleNames = ['User', 'Creator', 'Journalist', 'Editor', 'Moderator', 'Admin', 'SuperAdmin'];
export const normalizeRole = (role: unknown): string => {
  if (typeof role === 'number') return roleNames[role] ?? String(role);
  if (typeof role === 'string' && /^\d+$/.test(role)) return roleNames[Number(role)] ?? role;
  return typeof role === 'string' && role ? role : 'User';
};

/** Who is signed in. The keys themselves stay with Admin's own server, see server/utils/session.ts. */
export const useAuth = () => {
  const user = useState<AdminUser | null>('auth_user', () => null);
  const door = useState<Door | null>('auth_door', () => null);
  const isLoading = useState<boolean>('auth_loading', () => false);

  /** With a password alone somebody isn't in yet. */
  const isAuthenticated = computed(() => !!user.value && !!door.value && door.value.state !== 'outside');
  const userRole = computed(() => user.value?.role || '');

  const isSuperAdmin = computed(() => user.value?.role === 'SuperAdmin');
  const isAdmin = computed(() => user.value?.role === 'Admin' || isSuperAdmin.value);
  const isEditor = computed(() => ['Editor', 'NewsEditor', 'Journalist', 'Admin', 'SuperAdmin'].includes(user.value?.role || ''));
  const isModerator = computed(() => ['Moderator', 'Admin', 'SuperAdmin'].includes(user.value?.role || ''));

  const hasRole = (role: string) => user.value?.role === role || isSuperAdmin.value;
  const hasAnyRole = (roles: string[]) => roles.some(r => hasRole(r));

  const take = (session: AdminSession) => {
    user.value = session.user;
    door.value = session.door;
    return user.value;
  };

  /** Null when nobody is signed in. Throws when that can't be found out right now. */
  const fetchSession = async () => {
    const asked = import.meta.server ? useRequestEvent()!.context.admin.session() : $fetch<AdminSession>('/api/session');
    isLoading.value = true;
    try {
      return take(await asked);
    } finally {
      isLoading.value = false;
    }
  };

  const login = async (account: string, password: string, stay = false) => {
    isLoading.value = true;
    try {
      take(await $fetch<AdminSession>('/api/session', { method: 'POST', body: { account, password, stay } }));
      return { success: true };
    } catch (err: any) {
      return { success: false, error: String(err?.data?.error || 'Signing in didn’t work. Try again.') };
    } finally {
      isLoading.value = false;
    }
  };

  const logout = async () => {
    await $fetch('/api/session', { method: 'DELETE' }).catch(() => {});
    user.value = null;
    door.value = null;
    await navigateTo('/login');
  };

  return {
    user,
    door,
    isLoading,
    isAuthenticated,
    userRole,
    isSuperAdmin,
    isAdmin,
    isEditor,
    isModerator,
    hasRole,
    hasAnyRole,
    fetchSession,
    login,
    logout
  };
};
