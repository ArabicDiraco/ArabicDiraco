import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
  let unreadCount = 0;

  if (locals.user && locals.w1) {
    try {
      const notifRes = await locals.w1.getNotifications(1, 1);
      unreadCount = notifRes.unreadCount ?? 0;
    } catch {
      unreadCount = 0;
    }
  }

  const theme = cookies.get('w1_theme') || 'system';
  const apiUrl = process.env.PUBLIC_W1_API_URL || 'http://localhost:5000';

  return {
    user: locals.user,
    unreadCount,
    theme,
    apiUrl
  };
};
