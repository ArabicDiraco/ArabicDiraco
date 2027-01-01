import { claimApproval, createApproval, getApproval, getMessage, logAudit, setApproval, updateMessage } from './db.mjs';
import { plain } from './sanitize.mjs';
import { isTestMode, platformName, sendPlatformReply } from './senders.mjs';

const CHANNELS = {
  'customer-support': { channel: 'SLACK_CHANNEL_CUSTOMER_SUPPORT', token: 'SLACK_BOT_TOKEN_CUSTOMER' },
  'customer-escalations': { channel: 'SLACK_CHANNEL_CUSTOMER_ESCALATIONS', token: 'SLACK_BOT_TOKEN_CUSTOMER' },
  finance: { channel: 'SLACK_CHANNEL_FINANCE', token: 'SLACK_BOT_TOKEN_FINANCE' },
  'network-incidents': { channel: 'SLACK_CHANNEL_NETWORK_INCIDENTS', token: 'SLACK_BOT_TOKEN_NETWORK' }
};
const setting = (name) => (process.env[name] || '').trim();
export const resolveSlackChannel = (key) => setting((CHANNELS[key] || CHANNELS['customer-support']).channel) || setting('SLACK_CHANNEL_TEST');
export const resolveSlackToken = (key) => setting((CHANNELS[key] || CHANNELS['customer-support']).token) || setting('SLACK_BOT_TOKEN');

/** Who may decide in Slack: their Slack ids. Being in the channel isn't enough, and with nobody on the list it only works in Admin. */
const allowed = () => setting('SLACK_ALLOWED_USERS').split(/[\s,]+/).filter((id) => /^[UW][A-Z0-9]{5,}$/.test(id));
export const mayDecide = (userId) => allowed().includes(String(userId || ''));

export function slackConfigSummary() {
  return {
    signingSecretConfigured: setting('SLACK_SIGNING_SECRET') !== '',
    botTokenConfigured: Object.values(CHANNELS).some((c) => setting(c.token)) || setting('SLACK_BOT_TOKEN') !== '',
    allowedUsers: allowed().length,
    channels: Object.entries(CHANNELS).map(([key, c]) => ({ key, envName: c.channel, configured: setting(c.channel) !== '' }))
  };
}

async function askSlack(method, token, body) {
  if (!token || isTestMode()) return null;
  try {
    const res = await fetch(`https://slack.com/api/${method}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000)
    });
    const data = await res.json();
    if (!data?.ok) console.warn(`[telebey-social] slack ${method}: ${plain(data?.error || `HTTP ${res.status}`, 80)}`);
    return data?.ok ? data : null;
  } catch {
    // It waits in Admin as well, so nothing is lost.
    console.warn(`[telebey-social] slack ${method}: no answer`);
    return null;
  }
}

/** Plain text in Slack stays plain: whatever a customer writes, it can't call anybody or look like a link of ours. */
const words = (text, most = 2900) => ({ type: 'plain_text', text: plain(text, most) || '-', emoji: false });
const section = (title, text) => ({ type: 'section', text: words(`${title}\n${text}`) });
const small = (text) => ({ type: 'context', elements: [words(text, 1900)] });

function drawCard(msg, approval) {
  const waits = approval?.status === 'pending';
  const blocks = [
    { type: 'header', text: words(`${msg.urgent ? 'URGENT: ' : ''}${platformName(msg.platform)} ${msg.kind === 'dm' ? 'message' : 'comment'} (${msg.intent})`, 140) },
    section(`From ${msg.senderHandle || 'somebody'} (${msg.language.toUpperCase()})`, msg.incomingText),
    section(waits ? 'Our draft' : 'Our answer', msg.finalReply || msg.draftReply)
  ];
  if (approval?.note) blocks.push(section('Look out', approval.note));
  if (waits && allowed().length) {
    const button = (action_id, text, style) => ({ type: 'button', action_id, text: words(text, 60), value: approval.id, ...(style ? { style } : {}) });
    blocks.push({ type: 'actions', block_id: `social_approval_${approval.id}`, elements: [button('social_approve', 'Approve & Send', 'primary'), button('social_edit', 'Edit Reply'), button('social_reject', 'Reject', 'danger')] });
  } else if (waits) blocks.push(small('Decide in Admin, under Telebey > Social Chatbot. To decide here, put the Slack ids of who may do that in SLACK_ALLOWED_USERS.'));
  else if (approval) blocks.push(small(`${{ approved: 'Approved', edited_approved: 'Edited and approved', rejected: 'Rejected', sending: 'Going out' }[approval.status] || approval.status} by ${approval.decidedBy}`));
  else blocks.push(small('This answer went out by itself.'));
  return blocks;
}

/** Puts it in the channel it belongs to: with buttons when somebody has to decide, else only to know. No customer's words in the notification. */
export async function escalateToSlack(msg, channelKey, approval) {
  const channel = resolveSlackChannel(channelKey);
  if (!channel) return;
  const text = `${platformName(msg.platform)}: ${approval ? 'an answer waits for you' : 'a question was answered'} (${msg.intent})`;
  const posted = await askSlack('chat.postMessage', resolveSlackToken(channelKey), { channel, text, blocks: drawCard(msg, approval), unfurl_links: false, unfurl_media: false });
  if (posted?.ts && approval) setApproval(approval.id, { slackTs: String(posted.ts), slackChannel: channelKey });
}

/** Takes the buttons away once somebody decided, here or in Admin. */
async function redraw(approvalId) {
  const approval = getApproval(approvalId);
  const channel = approval && resolveSlackChannel(approval.slackChannel);
  if (!approval?.slackTs || !channel) return;
  const msg = getMessage(approval.messageId);
  await askSlack('chat.update', resolveSlackToken(approval.slackChannel), { channel, ts: approval.slackTs, text: `${platformName(msg.platform)}: ${approval.status}`, blocks: drawCard(msg, approval) });
}

/** What a person decides, in Slack or in Admin. Only the first one counts, and only what really went out is called sent. */
export async function applyApprovalDecision(approvalId, { action, actor, editedReply = '' }) {
  const waiting = getApproval(approvalId);
  if (!waiting) return { error: 'This isn’t there any more.', statusCode: 404 };
  const own = String(editedReply || '').trim();
  if (action === 'edit' && !own) return { error: 'Write an answer first.', statusCode: 400 };
  if (own.length > 900) return { error: 'Make the answer shorter: at most 900 characters.', statusCode: 400 };
  const reply = action === 'edit' ? own : waiting.draftReply;

  const approval = claimApproval(approvalId, { status: action === 'reject' ? 'rejected' : 'sending', decidedBy: actor, editedReply: action === 'reject' ? '' : reply });
  if (!approval) return { error: 'Somebody already decided this.', statusCode: 409 };
  const id = approval.messageId;
  if (action === 'reject') {
    updateMessage(id, { status: 'rejected' });
    logAudit(actor, 'SOCIAL_REJECT', id, approval.platform);
  } else {
    const msg = updateMessage(id, { status: 'sending', finalReply: reply });
    const sent = await sendPlatformReply(msg, reply);
    logAudit(actor, action === 'edit' ? 'SOCIAL_EDIT_APPROVE' : 'SOCIAL_APPROVE', id, `${approval.platform}: ${sent.detail}`);
    if (!sent.ok) {
      const note = sent.unsure ? `${platformName(msg.platform)} didn’t say whether the answer arrived. Look there first, so nobody gets it twice.` : sent.detail;
      updateMessage(id, { status: 'pending_approval', draftReply: reply, finalReply: '', providerResponse: sent.detail });
      createApproval({ messageId: id, note });
      void redraw(approvalId);
      return { error: note, statusCode: 502 };
    }
    setApproval(approvalId, { status: action === 'edit' ? 'edited_approved' : 'approved' });
    updateMessage(id, { status: sent.testMode ? 'test_logged' : 'sent', providerResponse: sent.detail });
  }
  void redraw(approvalId);
  return { ok: true, approval: getApproval(approvalId), message: getMessage(id) };
}

/** Says something to the one who pressed the button, and to nobody else. */
async function whisper(responseUrl, text) {
  if (!/^https:\/\/hooks\.slack\.com\//.test(String(responseUrl || ''))) return;
  await fetch(responseUrl, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ response_type: 'ephemeral', replace_original: false, text }), redirect: 'error', signal: AbortSignal.timeout(10_000)
  }).catch(() => {});
}

/**
 * A button or a filled in window in Slack. Slack wants an answer within three seconds, so `answer` goes back at once and `work` happens
 * after that. How it ended shows on the card itself.
 */
export function handleSlackInteractivePayload(payload) {
  const user = payload?.user || {};
  const actor = `slack:${plain(user.username || user.name, 60)} (${plain(user.id, 20)})`;
  const no = `You can’t decide this in Slack yet. Ask an administrator to add your Slack id ${plain(user.id, 20)} to SLACK_ALLOWED_USERS, or decide in Admin.`;

  if (payload?.type === 'view_submission' && payload.view?.callback_id === 'social_edit_modal') {
    const wrong = (text) => ({ answer: { response_action: 'errors', errors: { reply_block: text } } });
    if (!mayDecide(user.id)) return wrong(no);
    const approvalId = String(payload.view.private_metadata || '');
    const editedReply = String(payload.view.state?.values?.reply_block?.reply_input?.value || '');
    if (getApproval(approvalId)?.status !== 'pending') return wrong('Somebody already decided this.');
    if (!editedReply.trim()) return wrong('Write an answer first.');
    return { answer: { response_action: 'clear' }, work: () => applyApprovalDecision(approvalId, { action: 'edit', actor, editedReply }) };
  }

  const pressed = payload?.actions?.[0];
  const approvalId = String(pressed?.value || '');
  const action = { social_approve: 'approve', social_reject: 'reject', social_edit: 'edit' }[pressed?.action_id];
  if (payload?.type !== 'block_actions' || !action) return { answer: null };
  if (!mayDecide(user.id)) return { answer: null, work: () => whisper(payload.response_url, no) };
  const approval = getApproval(approvalId);
  if (approval?.status !== 'pending') return { answer: null, work: () => whisper(payload.response_url, 'Somebody already decided this.') };
  if (action === 'edit') return { answer: null, work: () => openEditor(approval, payload) };
  return {
    answer: null,
    work: async () => {
      const result = await applyApprovalDecision(approvalId, { action, actor });
      if (result.error) await whisper(payload.response_url, result.error);
    }
  };
}

const openEditor = (approval, payload) =>
  askSlack('views.open', resolveSlackToken(approval.slackChannel || 'customer-support'), {
    trigger_id: payload.trigger_id,
    view: {
      type: 'modal',
      callback_id: 'social_edit_modal',
      private_metadata: approval.id,
      title: words('Edit Telebey Reply', 24),
      submit: words('Approve & Send', 24),
      close: words('Cancel', 24),
      blocks: [
        {
          type: 'input',
          block_id: 'reply_block',
          label: words(`Reply (${platformName(approval.platform)}, ${approval.language.toUpperCase()})`, 100),
          element: { type: 'plain_text_input', action_id: 'reply_input', multiline: true, max_length: 900, initial_value: approval.draftReply }
        }
      ]
    }
  });
