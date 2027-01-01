<script setup lang="ts">
import { CheckCircle2, Database, MessageCircle, RefreshCw, ShieldAlert, XCircle } from 'lucide-vue-next';

useHead({ title: 'Telebey Social Chatbot' });

interface AccountInfo {
  platform: string;
  label: string;
  handle: string;
  fallbackHandle: string;
  apiType: string;
  webhookUrl: string | null;
  supportsDm: boolean;
  supportsComments: boolean;
  requiredEnv: string[];
  missingEnv: string[];
  configured: boolean;
  canAnswer?: boolean;
  note?: string;
}

interface ApprovalRow {
  id: string;
  messageId: string;
  platform: string;
  kind: string;
  senderHandle: string;
  incomingText: string;
  language: string;
  intent: string;
  urgent: boolean;
  draftReply: string;
  editedReply: string;
  note: string;
  status: string;
  decidedBy: string;
  slackChannel: string;
  createdAt: string;
  receivedAt: string;
}

interface MessageRow {
  id: string;
  platform: string;
  kind: string;
  senderHandle: string;
  incomingText: string;
  language: string;
  intent: string;
  urgent: boolean;
  draftReply: string;
  finalReply: string;
  status: string;
  slackChannel: string;
  createdAt: string;
}

interface Overview {
  region: string;
  testMode: boolean;
  requireApprovalAlways: boolean;
  publicWebhookBaseUrl: string;
  company: string;
  website: string;
  email: string;
  launchStatus: {
    launched: boolean;
    verifiedCustomers: number;
    customSpnName: string;
    customSpnVerified: boolean;
    customSpnRequiredTests: string[];
  };
  hardRules: string[];
  slack: {
    signingSecretConfigured: boolean;
    botTokenConfigured: boolean;
    allowedUsers: number;
    channels: { key: string; envName: string; configured: boolean }[];
  };
  accounts: AccountInfo[];
  stats: {
    verifiedAt: string;
    totalMessages: number;
    sentReplies: number;
    testLoggedReplies: number;
    pendingApprovals: number;
    spamBlocked: number;
    rejectedReplies: number;
    failedMessages: number;
    queuePending: number;
    queueDeadLetter: number;
    byPlatform: Record<string, number>;
    byIntent: Record<string, number>;
    byLanguage: Record<string, number>;
  };
  backup: { lastGood: { at: string; messages: number; places: Record<string, string> } | null; last: { error: string }[]; late: boolean; buckets: string[] };
  ownKey: boolean;
  approvals: ApprovalRow[];
  messages: MessageRow[];
}

const STATUS: Record<string, string> = {
  pending: 'Waits for you', sending: 'Going out', approved: 'Sent', edited_approved: 'Edited and sent', rejected: 'Not sent',
  queued: 'In line', sent: 'Sent', test_logged: 'Test, not sent', pending_approval: 'Waits for you', spam_blocked: 'Spam', failed: 'Failed',
};
const { problem } = useTelebey();

const overview = ref<Overview | null>(null);
const busy = ref(true);
const error = ref('');
const notice = ref('');
const edits = reactive<Record<string, string>>({});

/** Does the job, shows how it went, and always looks again: somebody else may have decided in Slack. */
async function run(job?: () => Promise<string>) {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    notice.value = (await job?.()) ?? '';
  } catch (e) {
    error.value = problem(e);
  }
  try {
    const now = await $fetch<Overview>('/api/telebey-social/overview');
    // What somebody is typing stays, unless the draft itself changed.
    for (const a of now.approvals) {
      const before = overview.value?.approvals.find((x) => x.id === a.id);
      if (a.status === 'pending' && (!(a.id in edits) || before?.draftReply !== a.draftReply)) edits[a.id] = a.draftReply;
    }
    overview.value = now;
  } catch (e) {
    error.value ||= problem(e);
  } finally {
    busy.value = false;
  }
}

const isChanged = (a: ApprovalRow) => (edits[a.id] ?? '').trim() !== a.draftReply.trim();
const send = (a: ApprovalRow) => run(async () => {
  const { message } = await $fetch<{ message: MessageRow }>(`/api/telebey-social/approvals/${a.id}`, {
    method: 'POST', body: isChanged(a) ? { action: 'edit', editedReply: edits[a.id] } : { action: 'approve' },
  });
  return message.status === 'test_logged' ? 'Approved. This is a test, so nothing went out.' : `Your answer is on ${labelOf(a.platform)}.`;
});
const reject = (a: ApprovalRow) => run(async () => {
  await $fetch(`/api/telebey-social/approvals/${a.id}`, { method: 'POST', body: { action: 'reject' } });
  return 'Nothing goes out for this one.';
});
const runBackup = () => run(async () => {
  const res = await $fetch<{ messages: number }>('/api/telebey-social/backup', { method: 'POST' });
  return `Backup made and checked: ${res.messages} messages.`;
});

const labelOf = (platform: string) => overview.value?.accounts.find((a) => a.platform === platform)?.label ?? platform;
const when = (at: string) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
/** These three only take an answer to a private message within 24 hours. */
function lastChance(a: ApprovalRow) {
  if (a.status !== 'pending' || a.kind !== 'dm' || !['whatsapp', 'instagram', 'facebook'].includes(a.platform)) return '';
  const until = Date.parse(a.receivedAt) + 86_400_000;
  return until < Date.now() ? `${labelOf(a.platform)} doesn’t take an answer any more: the message is older than 24 hours.` : `Answer before ${when(new Date(until).toISOString())}.`;
}
onMounted(() => run());
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><MessageCircle :size="22" /> Telebey Social Chatbot</h1>
        <p class="cms-desc">What people ask on social media and in chat apps, in English, Arabic, Dutch and French. The chatbot gives the fixed answers itself. Anything about money, complaints or contracts waits for you, here or in Slack.</p>
      </div>
      <div class="tb-head-actions">
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="runBackup"><Database :size="15" /> Back up now</button>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="run()"><RefreshCw :size="15" /> Refresh</button>
      </div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="tb-notice" role="status">{{ notice }}</div>
    <p v-if="!overview && busy" class="cms-muted">Loading…</p>

    <template v-if="overview">
      <p v-if="!overview.ownKey" class="cms-error" role="alert">The chatbot made its own key next to its data. Set DATA_KEY on that server before you go live, and keep a copy somewhere else.</p>
      <p v-if="overview.backup.late" class="cms-error" role="alert">There is no recent backup of the chatbot. {{ overview.backup.last[0]?.error || 'Is the backup container running?' }}</p>
      <p v-else-if="overview.backup.last[0]?.error" class="cms-error" role="alert">The last backup isn’t in every bucket: {{ overview.backup.last[0].error }}</p>
      <!-- Real Verified Counts -->
      <section class="tb-kpi-grid">
        <article class="cms-card">
          <span class="tb-kpi-label">Messages</span>
          <strong class="tb-kpi-val">{{ overview.stats.totalMessages }}</strong>
          <small class="cms-muted">Last backup: {{ overview.backup.lastGood ? when(overview.backup.lastGood.at) : 'never' }}</small>
        </article>
        <article class="cms-card">
          <span class="tb-kpi-label">Wait for you</span>
          <strong class="tb-kpi-val">{{ overview.stats.pendingApprovals }}</strong>
          <small class="cms-muted">{{ overview.slack.allowedUsers ? `${overview.slack.allowedUsers} people can also decide in Slack` : 'Nobody can decide in Slack yet: set SLACK_ALLOWED_USERS' }}</small>
        </article>
        <article class="cms-card">
          <span class="tb-kpi-label">Answers sent</span>
          <strong class="tb-kpi-val">{{ overview.stats.sentReplies }}</strong>
          <small class="cms-muted">{{ overview.testMode ? `Test mode is on: nothing goes out. ${overview.stats.testLoggedReplies} test answers` : 'Live' }}</small>
        </article>
        <article class="cms-card">
          <span class="tb-kpi-label">Spam stopped</span>
          <strong class="tb-kpi-val">{{ overview.stats.spamBlocked }}</strong>
          <small class="cms-muted">{{ overview.stats.queuePending }} in line, {{ overview.stats.queueDeadLetter }} failed</small>
        </article>
      </section>

      <!-- Human Approval Queue -->
      <section class="cms-card tb-table-wrap tb-gap">
        <div class="tb-card-head">
          <h2>Answers that wait for you</h2>
          <span class="cms-muted">Change the text if you like, then send it</span>
        </div>
        <table class="tb-table tb-stack">
          <thead>
            <tr>
              <th>Platform</th>
              <th>About</th>
              <th>They wrote</th>
              <th>Answer</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in overview.approvals" :key="a.id">
              <td>
                <strong>{{ labelOf(a.platform) }}</strong>
                <div class="cms-muted">{{ a.kind === 'dm' ? 'Message' : 'Comment' }}, {{ a.senderHandle }}</div>
                <div class="cms-muted">{{ when(a.receivedAt) }}</div>
              </td>
              <td>
                <span v-if="a.urgent" class="tb-pill tb-pill--failed">Urgent</span>
                <span class="tb-pill">{{ a.intent }}</span>
                <span class="tb-pill">{{ a.language.toUpperCase() }}</span>
              </td>
              <td dir="auto" class="tb-words">{{ a.incomingText }}</td>
              <td class="tb-words">
                <textarea v-if="a.status === 'pending'" v-model="edits[a.id]" class="form-input tb-edit-box" rows="5" maxlength="900" dir="auto" :aria-label="`Answer to ${a.senderHandle}`" />
                <span v-else dir="auto">{{ a.editedReply || a.draftReply }}</span>
                <p v-if="a.note" class="tb-note" role="note">{{ a.note }}</p>
                <p v-if="lastChance(a)" class="cms-muted">{{ lastChance(a) }}</p>
              </td>
              <td><span :class="`tb-pill tb-pill--${a.status}`">{{ STATUS[a.status] || a.status }}</span></td>
              <td>
                <div v-if="a.status === 'pending'" class="tb-btn-group">
                  <button type="button" class="btn btn-primary btn-sm" :disabled="busy || !edits[a.id]?.trim()" @click="send(a)">{{ isChanged(a) ? 'Send my text' : 'Send' }}</button>
                  <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="reject(a)">Don’t send</button>
                </div>
                <span v-else class="cms-muted">{{ a.decidedBy.replace(/^admin:/, '') }}</span>
              </td>
            </tr>
            <tr v-if="!overview.approvals.length"><td colspan="6" class="cms-muted">Nothing waits for you.</td></tr>
          </tbody>
        </table>
      </section>

      <!-- Pre-launch & SPN Guardrail -->
      <section class="cms-card tb-guard">
        <h2><ShieldAlert :size="18" /> What the chatbot tells people ({{ overview.company }})</h2>
        <p>
          <strong>Launch status:</strong> {{ overview.launchStatus.launched ? 'Live' : 'Not launched yet (0 customers — UAE, Saudi Arabia & travel eSIM coming soon)' }}
          <br /><strong>SPN {{ overview.launchStatus.customSpnName }}:</strong> {{ overview.launchStatus.customSpnVerified ? 'Verified' : 'Unverified (do not promise before Dubai du & Etisalat iPhone/Android tests)' }}
        </p>
        <p v-if="!overview.launchStatus.launched">The fixed answers still say that Telebey isn’t open and has no prices yet. Change <code>config/replies.json</code> and <code>config/accounts.json</code> of the chatbot on the day you open.</p>
        <ul class="tb-rules">
          <li v-for="r in overview.hardRules" :key="r">{{ r }}</li>
        </ul>
      </section>

      <!-- Connected Official Accounts & Webhook URLs -->
      <section class="cms-card tb-table-wrap tb-gap">
        <div class="tb-card-head">
          <h2>Accounts</h2>
          <span class="cms-muted">Put the webhook address in the settings of each platform</span>
        </div>
        <table class="tb-table">
          <thead>
            <tr>
              <th>Platform</th>
              <th>Handle</th>
              <th>Webhook address</th>
              <th>Messages</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="acc in overview.accounts" :key="acc.platform">
              <td>
                <strong>{{ acc.label }}</strong>
                <div class="cms-muted">{{ acc.apiType }}</div>
                <div v-if="acc.note" class="cms-muted">{{ acc.note }}</div>
              </td>
              <td class="mono">{{ acc.handle }}</td>
              <td class="mono">{{ acc.webhookUrl || (acc.requiredEnv.length ? 'Not needed' : 'Brand presence only') }}</td>
              <td>{{ overview.stats.byPlatform[acc.platform] || 0 }}</td>
              <td>
                <span v-if="!acc.requiredEnv.length" class="cms-muted">Only a page</span>
                <span v-else-if="acc.canAnswer === false" class="tb-muted-tag"><XCircle :size="14" /> Answer there yourself</span>
                <span v-else-if="acc.configured" class="tb-ok"><CheckCircle2 :size="14" /> Connected</span>
                <span v-else class="tb-muted-tag"><XCircle :size="14" /> Set {{ acc.missingEnv.join(', ') }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Real Message & Reply Log -->
      <section class="cms-card tb-table-wrap">
        <div class="tb-card-head">
          <h2>Latest messages</h2>
          <span class="cms-muted">Passwords, codes and card numbers are never kept. Messages go after 90 days</span>
        </div>
        <table class="tb-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Platform</th>
              <th>About</th>
              <th>They wrote</th>
              <th>Answer</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in overview.messages" :key="m.id">
              <td>{{ when(m.createdAt) }}</td>
              <td><strong>{{ labelOf(m.platform) }}</strong><div class="cms-muted">{{ m.kind === 'dm' ? 'Message' : 'Comment' }}, {{ m.senderHandle }}</div></td>
              <td><span class="tb-pill">{{ m.language.toUpperCase() }}</span> <span class="tb-pill">{{ m.intent }}</span></td>
              <td dir="auto" class="tb-words">{{ m.incomingText }}</td>
              <td dir="auto" class="tb-words">{{ m.finalReply || m.draftReply }}</td>
              <td><span :class="`tb-pill tb-pill--${m.status}`">{{ STATUS[m.status] || m.status }}</span></td>
            </tr>
            <tr v-if="!overview.messages.length"><td colspan="6" class="cms-muted">No messages yet.</td></tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<style scoped>
.tb-head-actions { display: flex; gap: 0.5rem; }
.tb-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.9rem; margin-bottom: 1rem; }
.tb-kpi-label { display: block; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-kpi-val { display: block; font-size: 1.45rem; margin: 0.3rem 0; }
.tb-notice { padding: 0.75rem 1rem; border-radius: 0.65rem; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; margin-bottom: 1rem; font-weight: 600; }
.tb-guard { margin-bottom: 1rem; border-left: 4px solid #d97706; }
.tb-guard h2 { display: flex; align-items: center; gap: 0.45rem; margin: 0 0 0.45rem; font-size: 1.05rem; }
.tb-rules { margin: 0.45rem 0 0; padding-left: 1.2rem; font-size: 0.85rem; }
.tb-gap { margin-bottom: 1rem; }
.tb-card-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 0.9rem 1rem 0.65rem; border-bottom: 1px solid var(--color-border, #e5e7eb); }
.tb-card-head h2 { margin: 0; font-size: 1rem; }
.tb-table-wrap { overflow-x: auto; padding: 0; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.7rem 0.85rem; border-bottom: 1px solid var(--color-border, #e5e7eb); vertical-align: top; }
.tb-table th { font-size: 0.73rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-words { min-width: 220px; overflow-wrap: anywhere; }
.tb-edit-box { min-width: 260px; font-size: 0.84rem; }
.tb-note { margin: 0.4rem 0 0; padding: 0.45rem 0.6rem; border-radius: 0.5rem; background: #fef3c7; color: #92400e; font-weight: 600; }
.tb-btn-group { display: flex; flex-direction: column; gap: 0.3rem; }
.tb-pill { display: inline-block; padding: 0.14rem 0.5rem; border-radius: 999px; font-size: 0.73rem; font-weight: 600; background: #f1f5f9; color: #334155; margin-right: 0.25rem; }
.tb-pill--sent, .tb-pill--approved, .tb-pill--edited_approved { background: #dcfce7; color: #166534; }
.tb-pill--test_logged { background: #dbeafe; color: #1d4ed8; }
.tb-pill--pending, .tb-pill--pending_approval { background: #fef3c7; color: #92400e; }
.tb-pill--rejected, .tb-pill--spam_blocked, .tb-pill--failed { background: #fee2e2; color: #991b1b; }
.tb-ok { display: inline-flex; align-items: center; gap: 0.3rem; font-weight: 600; color: #166534; }
.tb-muted-tag { display: inline-flex; align-items: center; gap: 0.3rem; color: #64748b; }
.tb-ok svg, .tb-muted-tag svg { flex: none; }
/* On a phone every answer is a card, so nobody has to push the table aside to type. */
@media (max-width: 760px) {
  .tb-stack thead { display: none; }
  .tb-stack, .tb-stack tbody, .tb-stack tr, .tb-stack td { display: block; width: 100%; }
  .tb-stack tr { padding: 0.8rem 1rem; border-bottom: 1px solid var(--color-border, #e5e7eb); }
  .tb-stack td { padding: 0.3rem 0; border: 0; }
  .tb-stack .tb-btn-group { flex-direction: row; }
}
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.79rem; }
</style>
