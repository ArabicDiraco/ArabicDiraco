import type { LayoutServerLoad } from './$types';
import { unreadConversations } from '$lib/server/chat';

export const load: LayoutServerLoad = async ({ locals, cookies, depends }) => {
  depends('chat:unread');
  let unreadCount = 0;

  if (locals.user && locals.arabicdiraco) {
    try {
      const notifRes = await locals.arabicdiraco.getNotifications(1, 1);
      unreadCount = notifRes.unreadCount ?? 0;
    } catch {
      unreadCount = 0;
    }
  }

  // conversations with unread messages: shows a dot on the chat icon
  const chatUnread = locals.user ? await unreadConversations(locals.user.id).catch(() => 0) : 0;

  const theme = cookies.get('arabicdiraco_theme') || 'system';
  const apiUrl = process.env.PUBLIC_ARABICDIRACO_API_URL || 'http://localhost:5000';

  return {
    user: locals.user,
    unreadCount,
    chatUnread,
    theme,
    apiUrl
  };
};
