import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
  let unreadCount = 0;

  if (locals.user && locals.arabicdiraco) {
    try {
      const notifRes = await locals.arabicdiraco.getNotifications(1, 1);
      unreadCount = notifRes.unreadCount ?? 0;
    } catch {
      unreadCount = 0;
    }
  }

  const theme = cookies.get('arabicdiraco_theme') || 'system';
  const apiUrl = process.env.PUBLIC_ARABICDIRACO_API_URL || 'http://localhost:5000';

  return {
    user: locals.user,
    unreadCount,
    theme,
    apiUrl
  };
};
