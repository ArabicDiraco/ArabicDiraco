/** Real screens of the Diro app (ArabicDiraco/Diro, docs/screens), served from static/app/{name}.webp. */
export const SCREENS = {
  'activity': { width: 786, height: 1704 },
  'card-settings': { width: 786, height: 2360 },
  'cards': { width: 786, height: 1704 },
  'direct-debits': { width: 786, height: 1704 },
  'help': { width: 786, height: 1702 },
  'home': { width: 786, height: 1704 },
  'live-chat': { width: 786, height: 1702 },
  'notifications': { width: 786, height: 1702 },
  'pay-a-link': { width: 786, height: 1704 },
  'payments': { width: 786, height: 1704 },
  'receive-money': { width: 786, height: 2360 },
  'report-fraud': { width: 786, height: 1702 },
  'requests': { width: 786, height: 1704 },
  'security': { width: 786, height: 1920 },
  'send-abroad': { width: 786, height: 1998 },
  'spending': { width: 786, height: 2080 },
  'transaction': { width: 786, height: 1998 },
  'virtual-card': { width: 786, height: 1702 },
  'your-accounts': { width: 786, height: 1704 },
} as const;

export type ScreenName = keyof typeof SCREENS;
