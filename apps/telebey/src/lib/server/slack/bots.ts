/**
 * Telebey Slack Workspace — 8 installed bots, each strictly isolated to its own channels.
 * All tokens and channel IDs come exclusively from server environment variables.
 * Never expose tokens to the frontend, chat responses, email, or git.
 */

export type SlackBotId =
  | 'central_ai'
  | 'network'
  | 'dev'
  | 'security'
  | 'customer'
  | 'finance'
  | 'hr'
  | 'executive';

export type SlackChannelKey =
  | 'test'
  | 'sales'
  | 'finance'
  | 'sim-esim-operations'
  | 'network-incidents'
  | 'customer-support'
  | 'incidents'
  | 'executive-management'
  | 'company-general'
  | 'engineering'
  | 'devops'
  | 'company-kpis'
  | 'hr';

export interface SlackBotSpec {
  id: SlackBotId;
  name: string;
  appId: string;
  tokenEnv: string;
  appTokenEnv: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  allowedChannels: readonly SlackChannelKey[];
  role: string;
}

export const SLACK_CHANNEL_ENVS: Record<SlackChannelKey, string> = {
  test: 'SLACK_CHANNEL_TEST',
  sales: 'SLACK_CHANNEL_SALES',
  finance: 'SLACK_CHANNEL_FINANCE',
  'sim-esim-operations': 'SLACK_CHANNEL_SIM_ESIM_OPERATIONS',
  'network-incidents': 'SLACK_CHANNEL_NETWORK_INCIDENTS',
  'customer-support': 'SLACK_CHANNEL_CUSTOMER_SUPPORT',
  incidents: 'SLACK_CHANNEL_INCIDENTS',
  'executive-management': 'SLACK_CHANNEL_EXECUTIVE_MANAGEMENT',
  'company-general': 'SLACK_CHANNEL_COMPANY_GENERAL',
  engineering: 'SLACK_CHANNEL_ENGINEERING',
  devops: 'SLACK_CHANNEL_DEVOPS',
  'company-kpis': 'SLACK_CHANNEL_COMPANY_KPIS',
  hr: 'SLACK_CHANNEL_HR'
};
/** Shorter names from before, plus SLACK_CHANNEL_ID as the default support/contact channel fallback. */
const EARLIER_ENVS: Partial<Record<SlackChannelKey, string>> = {
  'sim-esim-operations': 'SLACK_CHANNEL_SIM_OPS',
  'executive-management': 'SLACK_CHANNEL_EXECUTIVE',
  'customer-support': 'SLACK_CHANNEL_ID'
};

export const SLACK_BOTS: Record<SlackBotId, SlackBotSpec> = {
  central_ai: {
    id: 'central_ai',
    name: 'Telebey Central AI',
    appId: 'A0D19U4S1ME',
    tokenEnv: 'SLACK_BOT_TOKEN_CENTRAL_AI',
    appTokenEnv: 'SLACK_APP_TOKEN_CENTRAL_AI',
    clientIdEnv: 'SLACK_CLIENT_ID_CENTRAL_AI',
    clientSecretEnv: 'SLACK_CLIENT_SECRET_CENTRAL_AI',
    allowedChannels: ['test', 'company-general', 'company-kpis'],
    role: 'Central AI coordinator (/telebey slash command, signups, private tests, daily KPIs)'
  },
  network: {
    id: 'network',
    name: 'Telebey Network',
    appId: 'A0D09PN4TQT',
    tokenEnv: 'SLACK_BOT_TOKEN_NETWORK',
    appTokenEnv: 'SLACK_APP_TOKEN_NETWORK',
    clientIdEnv: 'SLACK_CLIENT_ID_NETWORK',
    clientSecretEnv: 'SLACK_CLIENT_SECRET_NETWORK',
    allowedChannels: ['test', 'sim-esim-operations', 'network-incidents'],
    role: 'SIM/eSIM provisioning failures and telecom carrier alerts'
  },
  dev: {
    id: 'dev',
    name: 'Telebey Dev',
    appId: 'A0D0EAHCMKQ',
    tokenEnv: 'SLACK_BOT_TOKEN_DEV',
    appTokenEnv: 'SLACK_APP_TOKEN_DEV',
    clientIdEnv: 'SLACK_CLIENT_ID_DEV',
    clientSecretEnv: 'SLACK_CLIENT_SECRET_DEV',
    allowedChannels: ['test', 'engineering', 'devops'],
    role: 'Website errors, API exceptions, and deployment alerts'
  },
  security: {
    id: 'security',
    name: 'Telebey Security',
    appId: 'A0D0L0T0PPE',
    tokenEnv: 'SLACK_BOT_TOKEN_SECURITY',
    appTokenEnv: 'SLACK_APP_TOKEN_SECURITY',
    clientIdEnv: 'SLACK_CLIENT_ID_SECURITY',
    clientSecretEnv: 'SLACK_CLIENT_SECRET_SECURITY',
    allowedChannels: ['test', 'incidents', 'network-incidents'],
    role: 'Urgent security & operational incidents'
  },
  customer: {
    id: 'customer',
    name: 'Telebey Customer',
    appId: 'A0D0A36M2D9',
    tokenEnv: 'SLACK_BOT_TOKEN_CUSTOMER',
    appTokenEnv: 'SLACK_APP_TOKEN_CUSTOMER',
    clientIdEnv: 'SLACK_CLIENT_ID_CUSTOMER',
    clientSecretEnv: 'SLACK_CLIENT_SECRET_CUSTOMER',
    allowedChannels: ['test', 'customer-support'],
    role: 'Customer support tickets and two-way live chat threads'
  },
  finance: {
    id: 'finance',
    name: 'Telebey Finance',
    appId: 'A0D0A3BGEDR',
    tokenEnv: 'SLACK_BOT_TOKEN_FINANCE',
    appTokenEnv: 'SLACK_APP_TOKEN_FINANCE',
    clientIdEnv: 'SLACK_CLIENT_ID_FINANCE',
    clientSecretEnv: 'SLACK_CLIENT_SECRET_FINANCE',
    allowedChannels: ['test', 'sales', 'finance'],
    role: 'Orders, payment failures, and human-approved finance reviews (never pays/refunds alone)'
  },
  hr: {
    id: 'hr',
    name: 'Telebey HR',
    appId: 'A0D0EB3A03Y',
    tokenEnv: 'SLACK_BOT_TOKEN_HR',
    appTokenEnv: 'SLACK_APP_TOKEN_HR',
    clientIdEnv: 'SLACK_CLIENT_ID_HR',
    clientSecretEnv: 'SLACK_CLIENT_SECRET_HR',
    allowedChannels: ['test', 'hr', 'company-general'],
    role: 'Team & company-general announcements'
  },
  executive: {
    id: 'executive',
    name: 'Telebey Executive',
    appId: 'A0D0B1L1AR3',
    tokenEnv: 'SLACK_BOT_TOKEN_EXECUTIVE',
    appTokenEnv: 'SLACK_APP_TOKEN_EXECUTIVE',
    clientIdEnv: 'SLACK_CLIENT_ID_EXECUTIVE',
    clientSecretEnv: 'SLACK_CLIENT_SECRET_EXECUTIVE',
    allowedChannels: ['test', 'executive-management', 'company-kpis'],
    role: 'Executive escalations and verified daily KPI summaries'
  }
};

const env = (name: string): string => (process.env[name] ?? '').trim();

/** Resolve bot token strictly from backend env; falls back to SLACK_BOT_TOKEN if role token isn't set. */
export const resolveBotToken = (botId: SlackBotId): string => env(SLACK_BOTS[botId].tokenEnv) || env('SLACK_BOT_TOKEN');

/** Resolve Socket Mode app-level token (xapp-...) strictly from backend env. */
export const resolveAppToken = (botId: SlackBotId): string =>
  env(SLACK_BOTS[botId].appTokenEnv) || (botId === 'central_ai' || botId === 'customer' ? env('SLACK_APP_TOKEN') : '');

/** Resolve signing secret for incoming Slack HTTP Events API / interactivity verification. */
export const resolveSigningSecret = (): string => env('SLACK_SIGNING_SECRET');

/** Startup check: reports missing required Slack env vars without ever printing secret values. */
export function validateSlackStartupConfig(): {
  ready: boolean;
  twoWayLiveChatReady: boolean;
  missing: string[];
  mode: 'events_api' | 'socket_mode' | 'both' | 'unconfigured';
} {
  const hasBotToken = Boolean(resolveBotToken('customer'));
  const hasChannel = Boolean(resolveChannelId('customer-support'));
  const hasSigningSecret = Boolean(resolveSigningSecret());
  const hasAppToken = Boolean(resolveAppToken('customer') || resolveAppToken('central_ai'));
  const missing: string[] = [];
  if (!hasBotToken) missing.push('SLACK_BOT_TOKEN (or SLACK_BOT_TOKEN_CUSTOMER)');
  if (!hasChannel) missing.push('SLACK_CHANNEL_ID (or SLACK_CHANNEL_CUSTOMER_SUPPORT)');
  if (!hasSigningSecret && !hasAppToken) missing.push('SLACK_SIGNING_SECRET (for Events API) or SLACK_APP_TOKEN (for Socket Mode)');
  const mode =
    hasSigningSecret && hasAppToken
      ? 'both'
      : hasSigningSecret
        ? 'events_api'
        : hasAppToken
          ? 'socket_mode'
          : 'unconfigured';
  return {
    ready: hasBotToken && hasChannel,
    twoWayLiveChatReady: hasBotToken && hasChannel && (hasSigningSecret || hasAppToken),
    missing,
    mode
  };
}

/** Resolve channel ID strictly from backend env. */
export const resolveChannelId = (channelKey: SlackChannelKey): string => env(SLACK_CHANNEL_ENVS[channelKey]) || env(EARLIER_ENVS[channelKey] ?? '');

/**
 * Who may press the buttons and use /telebey: Slack member IDs. Being in the channel isn't enough, because guests and new
 * people can be there too. Empty means nobody in Slack, and then it only works in Admin.
 */
export const slackDeciders = (): string[] => env('SLACK_ALLOWED_USERS').split(/[\s,]+/).filter((id) => /^[UW][A-Z0-9]{2,}$/.test(id));

/** Enforce strict channel isolation: each bot may only post to its own assigned channels. */
export function canBotPostToChannel(botId: SlackBotId, channelKey: SlackChannelKey): boolean {
  return SLACK_BOTS[botId].allowedChannels.includes(channelKey);
}

/** What is still missing before it all works, for the list under Go Live. Nothing is sent to #hr by itself, so that one can wait. */
export function slackMissing(): string {
  const bots = Object.values(SLACK_BOTS).filter((b) => !resolveBotToken(b.id));
  if (bots.length === Object.keys(SLACK_BOTS).length) return 'Off, so the team hears about orders, questions and trouble only here and by email. Set SLACK_BOT_TOKEN and the channels.';
  const channels = (Object.keys(SLACK_CHANNEL_ENVS) as SlackChannelKey[]).filter((k) => k !== 'hr' && !resolveChannelId(k));
  return [
    bots.length && `No token for ${bots.map((b) => b.name).join(', ')}.`,
    channels.length && `No channel ID for ${channels.map((k) => `#${k}`).join(', ')}.`,
    !resolveAppToken('central_ai') && !env('SLACK_SIGNING_SECRET') && 'Its buttons and /telebey don’t work: set SLACK_APP_TOKEN.',
    !slackDeciders().length && 'Nobody may press its buttons yet: put their member IDs in SLACK_ALLOWED_USERS.'
  ].filter(Boolean).join(' ');
}

/** Safe, secret-free readiness snapshot for the Admin dashboard. */
export function slackBotStatusList() {
  return Object.values(SLACK_BOTS).map((spec) => ({
    id: spec.id,
    name: spec.name,
    appId: spec.appId,
    role: spec.role,
    allowedChannels: [...spec.allowedChannels],
    tokenEnv: spec.tokenEnv,
    appTokenEnv: spec.appTokenEnv,
    hasDedicatedToken: env(spec.tokenEnv) !== '',
    hasToken: resolveBotToken(spec.id) !== '',
    hasSocketToken: resolveAppToken(spec.id) !== ''
  }));
}

export const slackChannelStatusList = () =>
  (Object.entries(SLACK_CHANNEL_ENVS) as [SlackChannelKey, string][]).map(([key, envName]) => ({ key, envName, configured: resolveChannelId(key) !== '' }));
