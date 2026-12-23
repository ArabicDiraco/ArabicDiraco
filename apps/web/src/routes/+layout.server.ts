import type { LayoutServerLoad } from './$types';
import { browserApiUrl } from '$lib/server/api';
import { unreadConversations } from '$lib/server/chat';
import { canLogIn } from '$lib/server/loginWays';
import { siteNavigation } from '$lib/server/navigation';
import { siteOrigin } from '$lib/server/siteOrigin';

export const load: LayoutServerLoad = async ({ locals, cookies, depends, url }) => {
  depends('chat:unread');
  let unreadCount = 0;

  if (locals.user && locals.arabicdiraco) {
    try {
      unreadCount = await locals.arabicdiraco.getUnreadNotificationCount();
    } catch {
      unreadCount = 0;
    }
  }

  // conversations with unread messages: shows a dot on the chat icon
  const chatUnread = locals.user ? await unreadConversations(locals.user.id).catch(() => 0) : 0;

  const theme = cookies.get('arabicdiraco_theme') || 'system';
  // Menu bar and footer links, shared by every DIRACO website (edited in the admin under Menu & footer).
  const navigation = await siteNavigation('main', 'en');

  return {
    user: locals.user,
    canLogIn: canLogIn(),
    unreadCount,
    chatUnread,
    theme,
    apiUrl: browserApiUrl(),
    siteOrigin: siteOrigin(url),
    navigation
  };
};
