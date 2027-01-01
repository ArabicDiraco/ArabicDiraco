import { randomUUID } from 'node:crypto';
import { siteUrl } from '../authenticSession';
import { keyFigures } from '../insights';
import { tooManyBy } from '../limit';
import { deleteRequests, type SupportMessage } from '../telebeySiteStore';
import { getDb, type ApiOrder } from '../telebeyStore';
import { askSlack } from './api';
import { canBotPostToChannel, resolveBotToken, resolveChannelId, slackDeciders, SLACK_BOTS, SLACK_CHANNEL_ENVS, type SlackBotId, type SlackChannelKey } from './bots';
import { enqueueSlackOutbox } from './liveChat';
import { createApprovalItem, logSlackEvent, type SlackApprovalRecord } from './store';
import { escaped, fields, header, inAdmin, masked, section, small } from './words';

/**
 * What the bots tell the team. A message says what happened and to which order, SIM or question. Who the customer is stays in Admin:
 * Slack is another company's, keeps everything, and more people look there than have to know.
 */

const HOUR = 3_600_000;
/** More than this in an hour is noise, or somebody who wants to make noise. All of it is in Admin or in the server's log as well. */
const MOST: Record<string, number> = { 'order.created': 120, 'website.error': 10 };
const MOST_OF_THE_REST = 40;

const hours = new Map<string, { until: number; n: number }>();
/** The how manieth of this kind it is, within an hour. */
function nth(kind: string): number {
  const h = hours.get(kind);
  if (h && h.until > Date.now()) return ++h.n;
  hours.set(kind, { until: Date.now() + HOUR, n: 1 });
  return 1;
}
/** One message about one thing. Somebody who tries a card five times is one piece of news. */
const told = (what: string, about: string): boolean => tooManyBy(about, `slack ${what}`, 1);

export interface SlackPost {
  botId: SlackBotId;
  channelKey: SlackChannelKey;
  channelOverride?: string;
  eventType: string;
  /** Shows in the notification and stays in our own log, so nothing in it that a customer typed. */
  text: string;
  blocks?: object[];
  /** What it is about. When that is deleted, the message goes from Slack too. */
  target?: string;
}

/** Posts a message via Slack Web API `chat.postMessage`, strictly respecting bot-to-channel isolation. */
export async function postToSlack(post: SlackPost): Promise<{ ok: boolean; ts?: string; error?: string; skipped?: boolean }> {
  const { botId, channelKey, eventType, target } = post;
  const bot = SLACK_BOTS[botId];
  const log = (ok: boolean, message: string, more: { slackTs?: string; channel?: string } = {}) => logSlackEvent({ botId, channelKey, eventType, ok, message, target, ...more });

  if (!canBotPostToChannel(botId, channelKey)) {
    const error = `Blocked: ${bot.name} is not allowed in channel "${channelKey}".`;
    await log(false, error);
    return { ok: false, error };
  }

  const token = resolveBotToken(botId);
  const channel = (post.channelOverride ?? '').trim() || resolveChannelId(channelKey);
  if (!token || !channel) {
    const missing = [!token && `${bot.tokenEnv} / SLACK_BOT_TOKEN`, !channel && SLACK_CHANNEL_ENVS[channelKey]].filter(Boolean).join(', ');
    const error = `Skipped (not configured): set ${missing}`;
    if (!told('not set up', `${eventType} ${channelKey}`)) await log(false, error);
    return { ok: false, skipped: true, error };
  }

  const most = MOST[eventType] ?? MOST_OF_THE_REST;
  const n = nth(`${eventType} ${channelKey}`);
  if (n > most) return { ok: false, skipped: true, error: `Skipped: more than ${most} of these within an hour.` };
  const last = n === most ? [small(`That makes ${most} of these within an hour. The next ones are only in Admin, until it is quieter.`)] : [];

  const sent = await askSlack('chat.postMessage', token, {
    channel, text: escaped(post.text), mrkdwn: false, parse: 'none', link_names: false, unfurl_links: false, unfurl_media: false,
    ...(post.blocks || last.length ? { blocks: [...(post.blocks ?? [section(post.text)]), ...last] } : {})
  });
  if (!sent.ok) {
    const error = `Slack chat.postMessage failed: ${sent.error}`;
    await log(false, error);
    return { ok: false, error };
  }
  await log(true, post.text, { slackTs: sent.ts, channel: sent.channel ?? channel });
  return { ok: true, ts: sent.ts };
}

export function approvalButtonsBlock(approvalId: string) {
  const button = (action_id: string, text: string, style?: string) => ({
    type: 'button', action_id, text: { type: 'plain_text', text }, value: approvalId, ...(style ? { style } : {})
  });
  return {
    type: 'actions',
    block_id: `telebey_actions_${approvalId}`,
    elements: [button('telebey_approve', 'Approve', 'primary'), button('telebey_reject', 'Reject', 'danger'), button('telebey_escalate', 'Escalate')]
  };
}
/** Buttons that nobody may press only make people press them. */
const decide = ({ id }: SlackApprovalRecord): object =>
  slackDeciders().length ? approvalButtonsBlock(id) : small('Decide in Admin, under Slack & Bots. To decide here, put the member IDs of who may do that in SLACK_ALLOWED_USERS.');

const fmtMoney = (cents: number, currency = 'USD') => `${currency.toUpperCase()} ${(cents / 100).toFixed(2)}`;
const orderLink = (id: string) => inAdmin(`/telebey/orders?find=${encodeURIComponent(id)}`, 'Open it in Admin');

/** 1. New Order → sales & finance channels (with human approval buttons). */
export async function notifyNewOrder(order: ApiOrder) {
  if (told('order', order.id)) return;
  const items = order.items.map((i) => `${i.productName} ×${i.quantity}`).join(', ') || 'eSIM package';
  const total = fmtMoney(order.totalCents, order.currency);
  const approval = await createApprovalItem({
    category: 'finance',
    targetId: order.id,
    summary: `Order ${order.id} · ${total} (${items})`,
    amountCents: order.totalCents,
    currency: order.currency,
    requiresHumanFinanceApproval: true,
    channelKey: 'finance'
  });

  const blocks = [
    header('New Telebey Order'),
    fields({
      'Order ID': order.id,
      Total: total,
      Status: order.status === 'processing' ? 'Waiting for payment' : order.status,
      For: order.businessId ? 'A company' : order.items.some((i) => i.homeId) ? 'HomeNet at an address' : 'A customer'
    }),
    section(`Items: ${items}`),
    ...orderLink(order.id),
    small('Finance guardrail: Human approval required. Bots never pay, refund, or sign contracts alone.'),
    decide(approval)
  ];
  const post = { botId: 'finance', eventType: 'order.created', text: `New order ${order.id} · ${total}`, blocks, target: order.id } as const;
  await Promise.all([postToSlack({ ...post, channelKey: 'sales' }), postToSlack({ ...post, channelKey: 'finance' })]);
}

/** 2. Payment Failed → finance channel (human review). `orderId` is empty when Stripe doesn't say which order it was. */
export async function notifyPaymentFailed(info: { orderId: string; payment: string; reason: string; amountCents?: number; currency?: string }) {
  const about = info.orderId || info.payment;
  if (told('payment', about)) return;
  const amount = info.amountCents !== undefined ? fmtMoney(info.amountCents, info.currency) : 'n/a';
  const reason = masked(info.reason);
  const approval = await createApprovalItem({
    category: 'finance',
    targetId: about,
    summary: `Payment failed for ${about} (${amount}): ${reason}`,
    amountCents: info.amountCents ?? null,
    currency: info.currency ?? 'USD',
    requiresHumanFinanceApproval: true,
    channelKey: 'finance'
  });
  await postToSlack({
    botId: 'finance', channelKey: 'finance', eventType: 'payment.failed', text: `Payment failed for ${about} (${amount})`, target: about,
    blocks: [
      header('Payment Failed — Finance Review'),
      fields({ [info.orderId ? 'Order ID' : 'Stripe payment']: about, Amount: amount }),
      section(`Reason: ${reason}`),
      ...(info.orderId ? orderLink(info.orderId) : []),
      small('Finance guardrail: Human action required in Stripe. Bots never charge or refund alone.'),
      decide(approval)
    ]
  });
}

/** 3. eSIM Activation Failed → sim-esim-operations & network-incidents (Telebey Network bot). */
export async function notifyEsimActivationFailed(info: { iccid?: string; orderId?: string | null; error: string }) {
  const sim = info.iccid ? `…${info.iccid.slice(-6)}` : 'none yet';
  const about = info.orderId || (info.iccid ? `SIM ${sim}` : 'SIM');
  if (told('esim', `${about} ${sim}`)) return;
  const error = masked(info.error);
  const approval = await createApprovalItem({ category: 'esim', targetId: about, summary: `eSIM ${sim} failed (${about}): ${error}`, channelKey: 'sim-esim-operations' });
  const blocks = [
    header('eSIM Activation Failed'),
    fields({ 'SIM number': sim, Order: info.orderId || 'n/a' }),
    section(`Error: ${error}`),
    ...(info.orderId ? orderLink(info.orderId) : inAdmin(`/telebey/sims?find=${(info.iccid ?? '').slice(-6)}`, 'Open it in Admin')),
    decide(approval)
  ];
  const post = { botId: 'network', eventType: 'esim.activation_failed', text: `eSIM ${sim} isn’t switched on (${about})`, blocks, target: about } as const;
  await Promise.all([postToSlack({ ...post, channelKey: 'sim-esim-operations' }), postToSlack({ ...post, channelKey: 'network-incidents' })]);
}

/** 4. Support Ticket / Contact Form → customer-support (Telebey Customer bot). */
export async function notifySupportTicket(ticket: SupportMessage): Promise<{ ok: boolean; queued: boolean; skipped: boolean; ts?: string }> {
  const kind = ticket.kind === 'homenet' ? 'HomeNet' : 'Support';
  const source = ticket.kind === 'homenet' ? 'Telebey Website – HomeNet Form' : 'Telebey Website – Contact Form';
  const sentAt = new Date(ticket.createdAt || Date.now()).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const includeDetails = process.env.SLACK_CONTACT_INCLUDE_DETAILS === 'true';

  const approval = await createApprovalItem({ category: 'support', targetId: ticket.id, summary: `${kind} ticket ${ticket.id}`, channelKey: 'customer-support' });
  const meta: Record<string, string> = {
    'Ticket ID': ticket.id,
    Source: source,
    Kind: kind,
    'Sent at': sentAt,
    From: ticket.account ? 'A customer who is signed in' : 'Somebody who isn’t signed in',
    ...(includeDetails && ticket.name ? { Name: ticket.name } : {}),
    ...(includeDetails && ticket.email ? { Email: ticket.email } : {})
  };
  const bodySubject = includeDetails ? ticket.subject : masked(ticket.subject);
  const bodyMessage = includeDetails ? ticket.message : masked(ticket.message);
  const blocks = [
    header('New Customer Support Ticket'),
    fields(meta),
    section(`${bodySubject}\n\n${bodyMessage}`),
    ...inAdmin(`/telebey/community?tab=inbox&find=${ticket.id}`, 'See who it is and answer in Admin'),
    decide(approval)
  ];
  const text = `New ${kind} ticket ${ticket.id} (${source})`;
  const res = await postToSlack({
    botId: 'customer',
    channelKey: 'customer-support',
    eventType: 'support.ticket',
    text,
    target: ticket.id,
    blocks
  });

  // If Slack is configured but temporarily unavailable, queue into persistent outbox so zero contact submissions are lost
  if (!res.ok && !res.skipped && resolveBotToken('customer') && resolveChannelId('customer-support')) {
    await enqueueSlackOutbox(
      'contact',
      ticket.id,
      {
        summary: text,
        slackBody: {
          text: escaped(text),
          mrkdwn: false,
          parse: 'none',
          link_names: false,
          unfurl_links: false,
          unfurl_media: false,
          blocks
        }
      },
      res.error || 'Temporary Slack delivery error'
    );
    return { ok: false, queued: true, skipped: false };
  }
  return { ok: res.ok, queued: false, skipped: Boolean(res.skipped), ts: res.ts };
}

/** 5. Urgent Incident → incidents (Security bot) & executive-management (Executive bot). Says which of them didn't get it. */
export async function notifyUrgentIncident(info: { title: string; detail: string; source: string; referenceId?: string }): Promise<{ ok: boolean; error: string }> {
  const ref = info.referenceId || `inc_${randomUUID().slice(0, 8)}`;
  const text = `URGENT INCIDENT [${ref}] ${info.title.slice(0, 120)}`;
  const approval = await createApprovalItem({ category: 'incident', targetId: ref, summary: `${text}: ${info.detail}`, channelKey: 'incidents' });
  const blocks = [
    header(`Urgent Incident: ${info.title.slice(0, 120)}`),
    fields({ 'Incident ID': ref, Source: info.source }),
    section(info.detail),
    decide(approval)
  ];
  const post = { eventType: 'incident.urgent', text, blocks, target: ref } as const;
  const sent = await Promise.all((['incidents', 'executive-management'] as const).map(async (channelKey, i) => ({
    channelKey, ...(await postToSlack({ ...post, channelKey, botId: i ? 'executive' : 'security' }))
  })));
  const arrived = sent.filter((s) => s.ok).map((s) => `#${s.channelKey}`);
  const missed = sent.filter((s) => !s.ok).map((s) => `#${s.channelKey}: ${s.error}`);
  return { ok: !missed.length, error: missed.length ? `${arrived.length ? `It is in ${arrived[0]}, but not in ` : 'It isn’t in '}${missed.join(' And not in ')}` : '' };
}

/** An alarm of the site itself → incidents (Security bot). What the server did can say which customer it was, so that is only in Admin. */
export async function notifySecurityAlarm(alarm: { title: string; level: string; incident?: number; todo: string[]; path: string }) {
  const sent = await postToSlack({
    botId: 'security', channelKey: 'incidents', eventType: 'security.alarm', text: `Telebey alarm: ${alarm.title.slice(0, 200)}`,
    blocks: [
      header(`Alarm: ${alarm.title}`),
      fields({ How: alarm.level, ...(alarm.incident && { Incident: alarm.incident }) }),
      ...(alarm.todo.length ? [section(alarm.todo.map((t, i) => `${i + 1}. ${t}`).join('\n'))] : []),
      ...inAdmin(alarm.path, 'Look at it in Admin')
    ]
  });
  if (!sent.ok) throw new Error(sent.error);
}
export const slackHearsAlarms = (): boolean => !!resolveBotToken('security') && !!resolveChannelId('incidents');

/** Sign-ins go after a while, but a line, an order or settings show that somebody was here before. */
async function cameBefore(userId: string): Promise<boolean> {
  await deleteRequests(); // makes the website's tables if nobody has opened a page yet
  const tables = ['telebey_sims', 'telebey_orders', 'telebey_user_profiles', 'telebey_homes', 'telebey_business_people'];
  return (await (await getDb()).execute({ sql: tables.map((t) => `SELECT 1 FROM ${t} WHERE user_id = ?1`).join(' UNION ALL ') + ' LIMIT 1', args: [userId] })).rows.length > 0;
}

/** 6. New Signup → company-general (Telebey Central AI bot). Everybody in the company is there, so it only says from which country. */
export async function notifyNewSignup(user: { id: string; country?: string }) {
  if (await cameBefore(user.id)) return;
  const country = /^[A-Z]{2}$/.test(user.country ?? '') ? new Intl.DisplayNames('en', { type: 'region' }).of(user.country!) : '';
  const text = `New Telebey customer signup${country ? ` from ${country}` : ''}`;
  await postToSlack({ botId: 'central_ai', channelKey: 'company-general', eventType: 'user.signup', text, blocks: [section(text)] });
}

/** 7. Website Error → engineering & devops (Telebey Dev bot). `route` is the page's own name: an address can have a key in it. */
export async function notifyWebsiteError(info: { route: string; method: string; status: number; message: string }) {
  const where = `${info.method} ${info.route}`;
  if (tooManyBy(where, 'slack error', 1, 1 / 60)) return;
  const blocks = [
    header(`Website Error (HTTP ${info.status})`),
    fields({ Route: where, Status: info.status }),
    section(masked(info.message).slice(0, 1200)),
    small('The server’s own log has the whole error.')
  ];
  const post = { botId: 'dev', eventType: 'website.error', text: `Website error ${info.status} on ${where}`, blocks } as const;
  await Promise.all([postToSlack({ ...post, channelKey: 'engineering' }), postToSlack({ ...post, channelKey: 'devops' })]);
}

/** Verified real-data KPI snapshot from SQLite — ZERO fake or estimated numbers. */
export const getVerifiedKpiSnapshot = async () => ({ verifiedAt: new Date().toISOString(), ...(await keyFigures()) });

/** 8. Daily Summary → company-kpis (Executive bot, verified database records only). */
export async function postDailyKpiSummary() {
  const kpi = await getVerifiedKpiSnapshot();
  const [today, total] = [fmtMoney(kpi.revenueLast24hCents), fmtMoney(kpi.revenueTotalCents)];
  const result = await postToSlack({
    botId: 'executive',
    channelKey: 'company-kpis',
    eventType: 'kpi.daily_summary',
    text: `Daily Telebey KPIs (verified): ${kpi.ordersLast24h} orders (24h) · ${kpi.ordersTotal} total · Revenue ${today} (24h) / ${total} total · ${kpi.activeEsims} active eSIMs · ${kpi.openSupportTickets} open support tickets.`,
    blocks: [
      header('Telebey Daily KPI Summary (Verified Data)'),
      fields({
        'Orders (24h / Total)': `${kpi.ordersLast24h} / ${kpi.ordersTotal}`,
        'Net Revenue (24h / Total)': `${today} / ${total}`,
        'Active eSIMs': kpi.activeEsims,
        'Support Tickets (Open / Total)': `${kpi.openSupportTickets} / ${kpi.supportTicketsTotal}`
      }),
      small(`Verified directly from the Telebey database at ${kpi.verifiedAt}. Zero estimates.`)
    ]
  });
  return { kpi, result };
}

/** Test Slack delivery to private channel first (SLACK_CHANNEL_TEST). */
export async function sendPrivateTestMessage(channelOverride?: string) {
  const kpi = await getVerifiedKpiSnapshot();
  const counts = `${kpi.ordersTotal} orders, ${kpi.activeEsims} active eSIMs, ${kpi.openSupportTickets} open tickets`;
  return postToSlack({
    botId: 'central_ai',
    channelKey: 'test',
    channelOverride,
    eventType: 'slack.private_test',
    text: `Telebey Central AI private channel test OK · Verified DB: ${counts}.`,
    blocks: [
      header('Telebey Slack Connection Test (Private Channel)'),
      section(`Connected from ${new URL(siteUrl()).host} at ${kpi.verifiedAt}.\nVerified live DB counts: ${counts}.`),
      small('Sent via backend SLACK_BOT_TOKEN only. Finance actions always require human approval.')
    ]
  });
}
