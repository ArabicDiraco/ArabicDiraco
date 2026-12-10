import type { Component } from 'vue';
import {
  LayoutDashboard,
  Newspaper,
  Zap,
  Mic,
  Music,
  Radio,
  BookOpen,
  Globe,
  Layers,
  Image,
  Cog,
  Users,
  BadgeCheck,
  Flag,
  MessageSquare,
  Repeat,
  CreditCard,
  Wallet,
  BarChart3,
  Code,
  ListChecks,
  HeartPulse,
  ScrollText,
  Settings,
} from 'lucide-vue-next';

export type BadgeKey = 'reports' | 'deadLetter';

export interface NavItem {
  label: string;
  path: string;
  icon: Component;
  exact?: boolean;
  visible?: boolean;
  /** extra words the search popup matches on */
  keywords?: string;
  badge?: BadgeKey;
}

export interface NavGroup {
  id: string;
  title: string;
  visible?: boolean;
  items: NavItem[];
}

export interface QuickAction {
  label: string;
  hint: string;
  icon: Component;
  /** a page to open, or a popup to open on that page (?new=1) */
  to: string;
  visible?: boolean;
}

/** One list of admin pages for the sidebar, the search popup and breadcrumbs. */
export const useAdminNav = () => {
  const { isEditor, isModerator } = useAuth();

  const groups = computed<NavGroup[]>(() => [
    {
      id: 'overview',
      title: 'Overview',
      items: [{ label: 'Dashboard', path: '/', icon: LayoutDashboard, keywords: 'home start stats' }],
    },
    {
      id: 'content',
      title: 'Content',
      visible: isEditor.value,
      items: [
        { label: 'News Articles', path: '/news', icon: Newspaper, keywords: 'articles stories editorial' },
        { label: 'Breaking News', path: '/news/breaking', icon: Zap, keywords: 'ticker urgent alert' },
        { label: 'Podcasts', path: '/podcasts', icon: Mic, keywords: 'episodes shows' },
        { label: 'Audio Tracks', path: '/audio', icon: Music, keywords: 'music sound' },
        { label: 'Radio Stations', path: '/radio', icon: Radio, keywords: 'live stream' },
        { label: 'Books Catalog', path: '/books', icon: BookOpen, keywords: 'reader chapters' },
      ],
    },
    {
      id: 'websites',
      title: 'Websites',
      visible: isEditor.value,
      items: [
        { label: 'DIRACO Website', path: '/sites/diraco', icon: Globe, keywords: 'corporate pages about' },
        { label: 'All Websites', path: '/sites', icon: Layers, exact: true, keywords: 'sites' },
      ],
    },
    {
      id: 'media',
      title: 'Media',
      items: [
        { label: 'Media Library', path: '/media', icon: Image, exact: true, keywords: 'images files uploads assets' },
        { label: 'Processing Jobs', path: '/media/jobs', icon: Cog, badge: 'deadLetter', keywords: 'queue transcoding failed' },
      ],
    },
    {
      id: 'people',
      title: 'People',
      items: [
        { label: 'Users', path: '/users', icon: Users, keywords: 'accounts roles members' },
        { label: 'Creator Verification', path: '/creators', icon: BadgeCheck, keywords: 'creators verify badge' },
        { label: 'Moderation Reports', path: '/moderation', icon: Flag, visible: isModerator.value, badge: 'reports', keywords: 'reports abuse flagged' },
        { label: 'Comments', path: '/comments', icon: MessageSquare, visible: isModerator.value, keywords: 'moderation replies' },
      ],
    },
    {
      id: 'business',
      title: 'Business',
      items: [
        { label: 'Subscriptions', path: '/subscriptions', icon: Repeat, keywords: 'members plans' },
        { label: 'Payments', path: '/payments', icon: CreditCard, keywords: 'transactions ledger' },
        { label: 'Creator Payouts', path: '/payouts', icon: Wallet, keywords: 'disbursements' },
        { label: 'Analytics', path: '/analytics', icon: BarChart3, keywords: 'traffic charts reports' },
      ],
    },
    {
      id: 'developers',
      title: 'Developers',
      items: [{ label: 'Apps & API keys', path: '/developers', icon: Code, keywords: 'applications client keys partners' }],
    },
    {
      id: 'system',
      title: 'System',
      items: [
        { label: 'Background Jobs', path: '/system/jobs', icon: ListChecks, keywords: 'outbox queue' },
        { label: 'System Health', path: '/system/health', icon: HeartPulse, keywords: 'status api database redis' },
        { label: 'Audit Trail', path: '/system/audit', icon: ScrollText, keywords: 'log history' },
        { label: 'Settings', path: '/settings', icon: Settings, keywords: 'configuration environment' },
      ],
    },
  ]);

  /** groups and items the signed-in role may see */
  const visibleGroups = computed(() =>
    groups.value
      .filter((g) => g.visible !== false)
      .map((g) => ({ ...g, items: g.items.filter((i) => i.visible !== false) }))
      .filter((g) => g.items.length > 0),
  );

  const allItems = computed(() => visibleGroups.value.flatMap((g) => g.items.map((i) => ({ ...i, group: g.title }))));

  const quickActions = computed<QuickAction[]>(() =>
    [
      { label: 'New article', hint: 'Write a news story', icon: Newspaper, to: '/news/new', visible: isEditor.value },
      { label: 'Breaking news', hint: 'Add a story to the ticker', icon: Zap, to: '/news/breaking?new=1', visible: isEditor.value },
      { label: 'Website page', hint: 'Edit the DIRACO website', icon: Globe, to: '/sites/diraco', visible: isEditor.value },
      { label: 'Upload media', hint: 'Open the media library', icon: Image, to: '/media' },
    ].filter((a) => a.visible !== false),
  );

  const route = useRoute();

  /** the most specific nav item for the current page (/news/breaking wins over /news) */
  const currentItem = computed(() => {
    const matches = allItems.value.filter(
      (i) => route.path === i.path || (!i.exact && i.path !== '/' && route.path.startsWith(i.path + '/')),
    );
    return matches.sort((a, b) => b.path.length - a.path.length)[0];
  });

  const isActive = (item: Pick<NavItem, 'path'>) => currentItem.value?.path === item.path;

  return { visibleGroups, allItems, quickActions, isActive, currentItem };
};
