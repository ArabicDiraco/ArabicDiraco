import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { passOn } from '$lib/server/slack/actions';
import { slackBotStatusList, slackChannelStatusList, slackDeciders, validateSlackStartupConfig } from '$lib/server/slack/bots';
import { getVerifiedKpiSnapshot, notifyUrgentIncident, postDailyKpiSummary, sendPrivateTestMessage } from '$lib/server/slack/client';
import { socketModeStatus } from '$lib/server/slack/socketMode';
import { listApprovals, listSlackEvents, recordApprovalDecision } from '$lib/server/slack/store';

async function snapshot() {
  const [kpi, approvals, events] = await Promise.all([
    getVerifiedKpiSnapshot(),
    listApprovals(50),
    listSlackEvents(50)
  ]);
  return {
    signingSecretConfigured: Boolean(process.env.SLACK_SIGNING_SECRET?.trim()),
    sharedBotTokenConfigured: Boolean(process.env.SLACK_BOT_TOKEN?.trim()),
    sharedAppTokenConfigured: Boolean(process.env.SLACK_APP_TOKEN?.trim()),
    defaultChannelConfigured: Boolean(process.env.SLACK_CHANNEL_ID?.trim()),
    liveChatConfig: validateSlackStartupConfig(),
    dailySummaryEnabled: process.env.SLACK_DAILY_SUMMARY_ENABLED === 'true',
    /** The member IDs of who may press the buttons and use /telebey in Slack. */
    deciders: slackDeciders(),
    bots: slackBotStatusList(),
    channels: slackChannelStatusList(),
    socketMode: socketModeStatus(),
    kpi,
    approvals,
    events
  };
}

export const GET: RequestHandler = async () => json(await snapshot());

export const POST: RequestHandler = async ({ request, locals }) => {
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    approvalId?: string;
    channel?: string;
    title?: string;
    detail?: string;
  };
  const by = `${locals.admin?.name ?? 'operator'} (Admin)`;

  if (body.action === 'test') {
    const result = await sendPrivateTestMessage(body.channel);
    return json({ result, state: await snapshot() }, { status: result.ok ? 200 : 400 });
  }

  if (body.action === 'daily_kpi') {
    const { result } = await postDailyKpiSummary();
    return json({ result, state: await snapshot() }, { status: result.ok ? 200 : 400 });
  }

  if (body.action === 'incident') {
    const title = (body.title ?? '').trim() || 'Manual Urgent Incident';
    const detail = (body.detail ?? '').trim() || 'Triggered from Telebey Admin Slack console.';
    const result = await notifyUrgentIncident({ title, detail, source: by });
    return json({ result, state: await snapshot() });
  }

  if (
    (body.action === 'approve' || body.action === 'reject' || body.action === 'escalate') &&
    body.approvalId
  ) {
    const decision = body.action === 'approve' ? 'approved' : body.action === 'reject' ? 'rejected' : 'escalated';
    const decided = await recordApprovalDecision(body.approvalId, decision, by, 'admin');
    if (!decided) return json({ error: 'Approval item not found.' }, { status: 404 });
    if (!decided.done) return json({ error: `This was already ${decided.item.status} by ${decided.item.decidedBy}.`, state: await snapshot() }, { status: 409 });
    const result = decision === 'escalated' ? await passOn(decided.item, by, 'Telebey Admin') : { ok: true, error: '' };
    return json({ approval: decided.item, result, state: await snapshot() });
  }

  return json({ error: 'Unknown Slack action.' }, { status: 400 });
};
