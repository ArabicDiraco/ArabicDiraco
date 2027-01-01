import { setTimeout as wait } from 'node:timers/promises';
import { providerCatalog, sellersNow, spnStatus } from '../supplier';
import { answerAt } from './api';
import { slackDeciders } from './bots';
import { getVerifiedKpiSnapshot, notifyUrgentIncident, postDailyKpiSummary } from './client';
import { countPending, listApprovals, recordApprovalDecision, type ApprovalStatus, type SlackApprovalRecord } from './store';
import { escaped, fields, header, small } from './words';

export interface SlashCommandInput {
  command: string;
  text: string;
  userId: string;
  userName: string;
  channelId: string;
}

export interface SlackCommandResponse {
  response_type: 'ephemeral' | 'in_channel';
  text: string;
  blocks?: unknown[];
}

/** Whoever is in the workspace can press and type. Only the people on the list are listened to, and with an empty list nobody is. */
const mayAct = (userId: string): boolean => slackDeciders().includes(userId);
/** People can give themselves any name in Slack, so the ID is always beside it. */
const whoIs = (id: string, name: string): string => {
  const own = name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60);
  return own && own !== id ? `${own} (${id})` : id;
};
const refusal = (userId: string): string =>
  `You can’t do this in Slack yet. Ask an administrator to add your member ID ${userId.replace(/\W/g, '').slice(0, 20)} to SLACK_ALLOWED_USERS, or do it in Admin.`;
const ephemeral = (text: string, blocks?: unknown[]): SlackCommandResponse => ({ response_type: 'ephemeral', text, ...(blocks ? { blocks } : {}) });
const dollars = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

const HELP = [
  '*Telebey Central AI (`/telebey`)*',
  '• `/telebey status` — Verified orders, revenue, active eSIMs, provider & SPN status',
  '• `/telebey kpis` — Verified KPI numbers (`/telebey kpis post` publishes to `#company-kpis`)',
  '• `/telebey provider` — Switchable eSIM providers (`firsty`, `miragetel`, `telnyx`, `zetexa`, `sudarva`) & Dubai SPN status',
  '• `/telebey approvals` — Pending human-approval items',
  '• `/telebey incident <details>` — Route an urgent incident to `#incidents` & `#executive-management`',
  '_Policy: Finance actions require human approval. Bots never pay, refund, or sign contracts alone._'
].join('\n');

/** Handles `/telebey` slash command for Telebey Central AI. Real verified data only, and only for the people on the list. */
export async function handleTelebeySlashCommand(input: SlashCommandInput): Promise<SlackCommandResponse> {
  const [sub = '', ...rest] = (input.text || '').trim().split(/\s+/);
  const arg = rest.join(' ').trim();
  const command = sub.toLowerCase();
  if (!['status', 'kpis', 'provider', 'providers', 'approvals', 'incident'].includes(command)) return ephemeral(HELP);
  if (!mayAct(input.userId)) return ephemeral(refusal(input.userId));

  if (command === 'status') {
    const [kpi, pending] = await Promise.all([getVerifiedKpiSnapshot(), countPending()]);
    const provider = sellersNow().flatMap((s) => s.supplier?.name ?? []).join(' and ') || 'Not connected (manual mode)';
    return ephemeral(
      `Telebey Status: ${kpi.ordersTotal} orders, ${dollars(kpi.revenueTotalCents)} net revenue, ${kpi.activeEsims} active eSIMs, ${kpi.openSupportTickets} open tickets, provider: ${provider}.`,
      [
        header('Telebey Central AI — Live Verified Status'),
        fields({
          'Orders (24h / Total)': `${kpi.ordersLast24h} / ${kpi.ordersTotal}`,
          'Net Revenue': dollars(kpi.revenueTotalCents),
          'Active eSIMs': kpi.activeEsims,
          'Open Support Tickets': kpi.openSupportTickets,
          'Active eSIM Provider': provider,
          'Pending Human Approvals': pending
        }),
        small(`SPN TELEBEY status: ${spnStatus().notice}`)
      ]
    );
  }

  if (command === 'kpis') {
    if (arg === 'post') {
      const { kpi, result } = await postDailyKpiSummary();
      return ephemeral(result.ok ? `Posted verified daily KPI summary to #company-kpis (${kpi.ordersTotal} orders, ${kpi.activeEsims} active eSIMs).` : `Could not post daily KPI summary: ${result.error}`);
    }
    const kpi = await getVerifiedKpiSnapshot();
    return ephemeral(
      `Verified KPIs (${kpi.verifiedAt}): Orders 24h=${kpi.ordersLast24h}, Total=${kpi.ordersTotal}, Net Revenue=${dollars(kpi.revenueTotalCents)}, Active eSIMs=${kpi.activeEsims}, Open Tickets=${kpi.openSupportTickets}. Run "/telebey kpis post" to publish to #company-kpis.`
    );
  }

  if (command === 'approvals') {
    const pending = (await listApprovals(10)).filter((a) => a.status === 'pending');
    if (!pending.length) return ephemeral('No pending human approvals. Reminder: bots never pay, refund, or sign contracts alone.');
    return ephemeral(
      `Pending human approvals (${await countPending()}):\n${pending.map((a) => `• \`${a.id}\` [${a.category}] ${escaped(a.summary)}`).join('\n')}\n\nFinance guardrail: bots never pay, refund, or sign contracts alone.`
    );
  }

  if (command === 'incident') {
    if (!arg) return ephemeral('Usage: `/telebey incident <description of urgent incident>`');
    const sent = await notifyUrgentIncident({ title: 'Manual Incident via /telebey', detail: arg, source: `Slack: ${whoIs(input.userId, input.userName)}` });
    return ephemeral(sent.ok ? 'Urgent incident logged and routed to #incidents and #executive-management.' : `The incident is in Admin, but not everybody got it. ${escaped(sent.error)}`);
  }

  const lines = providerCatalog().map((p) => `• *${p.label}* (\`${p.id}\`): ${p.active ? 'ACTIVE' : 'standby'} · ${p.configured ? 'credentials set' : 'not configured'}${p.proven ? '' : ' · not proven, written without their documents'}`);
  return ephemeral(`Switchable eSIM providers:\n${lines.join('\n')}\n\n${spnStatus().notice}`);
}

/** Slack waits three seconds. What takes longer comes after it, at the address that Slack gives for that. */
export async function answerCommand(input: SlashCommandInput, responseUrl: string): Promise<SlackCommandResponse> {
  const work = handleTelebeySlashCommand(input).catch((err) => {
    console.error('[slack]', err);
    return ephemeral('That didn’t work. Try again, or look in Admin.');
  });
  const first = await Promise.race([work, wait(2000, null)]);
  if (first) return first;
  void work.then((late) => answerAt(responseUrl, { ...late }));
  return ephemeral('One moment…');
}

export interface InteractivePayload {
  type?: string;
  user?: { id?: string; username?: string; name?: string };
  actions?: Array<{ action_id?: string; value?: string }>;
  message?: { blocks?: Array<{ type?: string }> };
  response_url?: string;
}

const DECISIONS: Record<string, Exclude<ApprovalStatus, 'pending'>> = { telebey_approve: 'approved', telebey_reject: 'rejected', telebey_escalate: 'escalated' };
const at = (time: string | null): string => (time ? ` at ${time.slice(0, 16).replace('T', ' ')} UTC` : '');

/** Passes an escalated item on to the people who have to look at it now. From Slack and from Admin. */
export const passOn = (item: SlackApprovalRecord, by: string, source: string) =>
  notifyUrgentIncident({ title: `Escalated ${item.category} item (${item.targetId})`, detail: `${item.summary}\nEscalated by ${by}.`, source, referenceId: item.id });

/**
 * Handles Slack Block Kit button clicks: approve, reject, escalate. It is only written down: no button moves money. The answer goes to
 * the message itself, so the buttons are gone for everybody once somebody decided.
 */
export async function handleSlackInteraction(payload: InteractivePayload): Promise<{ ok: boolean; text: string }> {
  const pressed = payload.actions?.[0];
  const approvalId = String(pressed?.value ?? '').trim();
  const status = DECISIONS[String(pressed?.action_id ?? '')];
  const userId = String(payload.user?.id ?? '');
  const by = whoIs(userId, String(payload.user?.username || payload.user?.name || ''));

  /** Only for whoever pressed. */
  const whisper = (text: string) => {
    void answerAt(payload.response_url ?? '', { response_type: 'ephemeral', replace_original: false, text });
    return { ok: false, text };
  };
  if (!status) return whisper(`Unsupported Slack action: ${escaped(String(pressed?.action_id ?? ''))}`);
  if (!mayAct(userId)) return whisper(refusal(userId));
  if (!approvalId) return whisper('Missing approval ID.');

  const decided = await recordApprovalDecision(approvalId, status, by, `slack: ${by}`);
  if (!decided) return whisper('This item isn’t there any more. Look in Admin.');
  const { item, done } = decided;
  const text = !done
    ? `This was already ${item.status} by ${item.decidedBy}${at(item.decidedAt)}.`
    : `${status[0].toUpperCase()}${status.slice(1)} by ${by}${at(item.decidedAt)}.${
        status === 'escalated' ? ' Passed on to #incidents and #executive-management.'
        : status === 'rejected' ? ' No automated action was taken.'
        : item.requiresHumanFinanceApproval ? ' Now do the payment, refund, or contract yourself in Stripe or Admin: bots never pay, refund, or sign contracts alone.'
        : ''
      }`;

  const card = (payload.message?.blocks ?? []).filter((b) => b.type !== 'actions');
  void answerAt(payload.response_url ?? '', card.length ? { replace_original: true, text, blocks: [...card, small(text)] } : { response_type: 'in_channel', replace_original: false, text });
  if (done && status === 'escalated') void passOn(item, by, 'Slack Escalate button').catch((err) => console.error('[slack]', err));
  return { ok: done, text };
}
