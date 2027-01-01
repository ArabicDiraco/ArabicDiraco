import { building } from '$app/environment';
import { answerCommand, handleSlackInteraction, type InteractivePayload } from './actions';
import { askSlack } from './api';
import { resolveAppToken, SLACK_BOTS, validateSlackStartupConfig, type SlackBotId } from './bots';
import { postDailyKpiSummary } from './client';
import { handleSlackEventCallback, startSlackOutboxWorker, type SlackEventEnvelope } from './liveChat';
import { sentSince } from './store';

/**
 * Slack Socket Mode with Node's own WebSocket: the site calls Slack, so Slack needs no address of ours to press a button or use
 * /telebey. It uses SLACK_APP_TOKEN (or SLACK_APP_TOKEN_* per bot), and without one it does nothing.
 */

const MINUTE = 60_000;
/** A line can die without either side hearing it. So now and then there is a new one, which starts before the old one stops. */
const RENEW = 30 * MINUTE;

interface Line {
  botId: SlackBotId;
  socket: WebSocket | null;
  opening: boolean;
  connected: boolean;
  lastConnectedAt: string | null;
  lastError: string;
  failures: number;
}
const lines = new Map<SlackBotId, Line>();

let stopping = false;
const later = (line: Line) => setTimeout(() => void connect(line), Math.min(10_000 * 2 ** line.failures++, 10 * MINUTE)).unref();

async function connect(line: Line): Promise<void> {
  if (line.opening || stopping) return;
  line.opening = true;
  const fail = (why: string) => {
    line.opening = false;
    line.lastError = why;
    console.warn(`[slack:socket] ${SLACK_BOTS[line.botId].name}: ${why}`);
    later(line);
  };
  const opened = await askSlack('apps.connections.open', resolveAppToken(line.botId));
  if (!opened.ok || !opened.url) return fail(`apps.connections.open: ${opened.error ?? 'no address'}`);
  if (!opened.url.startsWith('wss://') && !process.env.SLACK_API_BASE) return fail('Slack gave an address that isn’t locked.');

  const before = line.socket;
  let socket: WebSocket;
  try { socket = new WebSocket(opened.url); } catch { return fail('Slack gave an address that doesn’t work.'); }
  let greeted = false;
  const tooLong = setTimeout(() => socket.close(), 15_000).unref();
  const hello = () => {
    clearTimeout(tooLong);
    greeted = true;
    Object.assign(line, { socket, opening: false, connected: true, failures: 0, lastError: '', lastConnectedAt: new Date().toISOString() });
    // It works, so the one before can go. Until now, Slack could use either of them.
    before?.close();
  };
  socket.addEventListener('message', (e) => void receive(line, socket, String(e.data), hello).catch((err) => console.error('[slack:socket]', err)));
  socket.addEventListener('close', () => {
    clearTimeout(tooLong);
    if (!greeted) return fail('The connection closed before Slack said hello.');
    if (line.socket !== socket) return;
    line.socket = null;
    line.connected = false;
    if (!line.opening) later(line);
  });
}

async function receive(line: Line, socket: WebSocket, raw: string, hello: () => void): Promise<void> {
  const envelope = JSON.parse(raw) as { type?: string; envelope_id?: string; reason?: string; payload?: Record<string, unknown> };
  if (envelope.type === 'hello') return hello();
  if (envelope.type === 'disconnect') {
    // Slack says so before it hangs up. Only when somebody switched Socket Mode off, there is no use in coming back at once.
    if (line.socket !== socket) return;
    if (envelope.reason === 'link_disabled') {
      line.lastError = 'Socket Mode is switched off in Slack.';
      socket.close();
    } else await connect(line);
    return;
  }
  if (!envelope.envelope_id) return;

  const received = (payload?: object) => socket.send(JSON.stringify({ envelope_id: envelope.envelope_id, ...(payload ? { payload } : {}) }));
  const p = envelope.payload ?? {};
  if (envelope.type === 'slash_commands') {
    const text = (name: string) => String(p[name] ?? '');
    received(await answerCommand({ command: text('command'), text: text('text'), userId: text('user_id'), userName: text('user_name'), channelId: text('channel_id') }, text('response_url')));
    return;
  }
  // Slack wants to hear within three seconds that it arrived. What came of it shows on the message itself.
  received();
  if (envelope.type === 'interactive') {
    await handleSlackInteraction(p as InteractivePayload);
  } else if (envelope.type === 'events_api') {
    await handleSlackEventCallback(p as SlackEventEnvelope);
  }
}

/** The first moment after the chosen hour, so a site that was away then still sends it, and one that starts again doesn't send it twice. */
async function dailySummary(hour: number): Promise<void> {
  const due = new Date();
  due.setUTCHours(hour, 0, 0, 0);
  if (Date.now() < due.getTime() || (await sentSince('kpi.daily_summary', due.toISOString()))) return;
  await postDailyKpiSummary();
}

let started = false;
export function startSlackSocketMode(): void {
  if (building || started) return;
  started = true;

  // Startup configuration verification (never prints secret values)
  const check = validateSlackStartupConfig();
  if (check.twoWayLiveChatReady) {
    console.info(`[slack] Startup check OK (mode: ${check.mode}).`);
  } else if (check.ready) {
    console.warn(`[slack] Outbound Slack ready, but two-way live chat replies need: ${check.missing.join('; ')}`);
  } else {
    console.info(`[slack] Not configured yet. Missing env vars: ${check.missing.join('; ')}`);
  }

  startSlackOutboxWorker();

  const seenAppTokens = new Set<string>();
  for (const botId of Object.keys(SLACK_BOTS) as SlackBotId[]) {
    const appToken = resolveAppToken(botId);
    if (!appToken || seenAppTokens.has(appToken)) continue;
    seenAppTokens.add(appToken);
    const line: Line = { botId, socket: null, opening: false, connected: false, lastConnectedAt: null, lastError: '', failures: 0 };
    lines.set(botId, line);
    void connect(line);
    setInterval(() => line.connected && void connect(line), RENEW).unref();
  }

  // An open line keeps the whole server going, so without this a new version would have to wait until the old one is killed.
  process.once('sveltekit:shutdown' as NodeJS.Signals, () => {
    stopping = true;
    for (const line of lines.values()) line.socket?.close();
    if (lines.size) setTimeout(() => process.exit(), 3000).unref();
  });

  // Optional daily verified KPI summary to #company-kpis (default 06:00 UTC = 10:00 Dubai)
  if (process.env.SLACK_DAILY_SUMMARY_ENABLED === 'true') {
    const hour = Number(process.env.SLACK_DAILY_SUMMARY_UTC_HOUR?.trim() || 6);
    const go = () => void dailySummary(Math.min(23, Math.max(0, Math.floor(hour) || 0))).catch((err) => console.error('[slack:kpi]', err));
    setTimeout(go, MINUTE).unref();
    setInterval(go, 5 * MINUTE).unref();
  }
}

export const socketModeStatus = () =>
  (Object.keys(SLACK_BOTS) as SlackBotId[]).map((botId) => {
    const line = lines.get(botId);
    return {
      botId,
      name: SLACK_BOTS[botId].name,
      configured: resolveAppToken(botId) !== '',
      connected: line?.connected ?? false,
      lastConnectedAt: line?.lastConnectedAt ?? null,
      lastError: line?.lastError ?? ''
    };
  });
