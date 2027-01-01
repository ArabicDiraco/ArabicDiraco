<script setup lang="ts">
import { MessageSquare, RefreshCw, Send } from 'lucide-vue-next';

useHead({ title: 'Telebey Slack & Bots' });

interface Approval {
  id: string; category: string; targetId: string; summary: string; requiresHumanFinanceApproval: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'escalated'; decidedBy: string; decidedAt: string | null; createdAt: string;
}
interface State {
  signingSecretConfigured: boolean;
  dailySummaryEnabled: boolean;
  /** Slack member IDs of who may press the buttons and use /telebey there. */
  deciders: string[];
  bots: { id: string; name: string; role: string; tokenEnv: string; appTokenEnv: string; allowedChannels: string[]; hasToken: boolean; hasDedicatedToken: boolean; hasSocketToken: boolean }[];
  channels: { key: string; envName: string; configured: boolean }[];
  socketMode: { botId: string; name: string; configured: boolean; connected: boolean; lastConnectedAt: string | null; lastError: string }[];
  kpi: {
    verifiedAt: string; ordersTotal: number; ordersLast24h: number; revenueTotalCents: number; revenueLast24hCents: number;
    activeEsims: number; customers: number; supportTicketsTotal: number; openSupportTickets: number;
  };
  approvals: Approval[];
  events: { id: string; botId: string; channelKey: string; eventType: string; ok: boolean; message: string; createdAt: string }[];
}
interface Answer { state?: State; result?: { ok: boolean; error?: string } }

const ADDRESS = '/api/telebey/slack';
const { problem, money } = useTelebey();
const data = ref<State | null>(null);
const busy = ref(true);
const error = ref('');
const notice = ref('');
const channel = ref('');
const incident = ref({ title: '', detail: '' });

const when = (at: string) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** False when it didn't work. `error` then says why. */
async function run(body?: Record<string, string>, done = ''): Promise<boolean> {
  busy.value = true;
  error.value = '';
  notice.value = '';
  try {
    const got: Answer = body ? await $fetch<Answer>(ADDRESS, { method: 'POST', body }) : { state: await $fetch<State>(ADDRESS) };
    if (got.state) data.value = got.state;
    if (got.result?.ok === false) error.value = got.result.error || 'Slack didn’t take it.';
    else notice.value = done;
  } catch (e) {
    const got = (e as { data?: Answer }).data;
    if (got?.state) data.value = got.state;
    error.value = got?.result?.error || problem(e);
  } finally {
    busy.value = false;
  }
  return !error.value;
}
async function sendIncident() {
  if (await run({ action: 'incident', ...incident.value }, 'Sent to #incidents and #executive-management.')) incident.value = { title: '', detail: '' };
}
onMounted(() => run());

const waiting = computed(() => (data.value?.approvals ?? []).filter((a) => a.status === 'pending').length);
/** What has to be filled in on the server before it all works. Nothing is sent to #hr by itself, so that one can wait. */
const missing = computed(() => {
  const s = data.value;
  if (!s) return [];
  const bots = s.bots.filter((b) => !b.hasToken);
  const channels = s.channels.filter((c) => !c.configured && c.key !== 'hr');
  const line = s.socketMode.some((x) => x.configured);
  return [
    bots.length === s.bots.length ? 'No bot has a token, so nothing is sent. Set SLACK_BOT_TOKEN, or one token for each bot.' : bots.length ? `No token for ${bots.map((b) => `${b.name} (${b.tokenEnv})`).join(', ')}.` : '',
    channels.length ? `No channel ID in ${channels.map((c) => c.envName).join(', ')}.` : '',
    line || s.signingSecretConfigured ? '' : 'Slack can’t reach the site, so its buttons and /telebey do nothing. Set SLACK_APP_TOKEN, then the site calls Slack. Or set SLACK_SIGNING_SECRET, then Slack calls the site.',
    s.deciders.length ? '' : 'Nobody may press the buttons or use /telebey in Slack. Put the member IDs of who may do that in SLACK_ALLOWED_USERS. Until then you decide here.',
  ].filter(Boolean);
});

const BADGE: Record<Approval['status'], string> = { pending: 'changed', approved: 'published', rejected: 'danger', escalated: 'danger' };
/** Where the order, question or SIM itself is. */
const placeOf = ({ targetId }: Approval): string =>
  targetId.startsWith('TB-') ? `/telebey/orders?find=${targetId}`
  : targetId.startsWith('msg-') ? `/telebey/community?tab=inbox&find=${targetId}`
  : /^SIM …\d+$/.test(targetId) ? `/telebey/sims?find=${targetId.slice(5)}`
  : '';
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><MessageSquare :size="22" /> Slack &amp; Bots</h1>
        <p class="cms-desc">Eight bots tell the team in Slack what happens, each only in its own channels. Who a customer is never goes to Slack: a link there opens it here.</p>
      </div>
      <button type="button" class="btn btn-secondary" :disabled="busy" @click="run()"><RefreshCw :size="15" /> Refresh</button>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <div v-if="notice" class="cms-success" role="status">{{ notice }}</div>

    <template v-if="data">
      <section v-if="missing.length" class="cms-card">
        <h2>Still to set on the server</h2>
        <ul class="todo"><li v-for="m in missing" :key="m">{{ m }}</li></ul>
      </section>

      <section class="cms-card">
        <h2>Now</h2>
        <dl class="counts">
          <div><dt>Orders, last 24 hours</dt><dd>{{ data.kpi.ordersLast24h }}</dd><small>{{ data.kpi.ordersTotal }} in total</small></div>
          <div><dt>Revenue, last 24 hours</dt><dd>{{ money(data.kpi.revenueLast24hCents) }}</dd><small>{{ money(data.kpi.revenueTotalCents) }} in total, without what was paid back</small></div>
          <div><dt>eSIMs switched on</dt><dd>{{ data.kpi.activeEsims }}</dd><small>{{ data.kpi.customers }} {{ data.kpi.customers === 1 ? 'customer' : 'customers' }}</small></div>
          <div><dt>Open questions</dt><dd>{{ data.kpi.openSupportTickets }}</dd><small>{{ data.kpi.supportTicketsTotal }} in total</small></div>
        </dl>
        <div class="acts">
          <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="run({ action: 'daily_kpi' }, 'Sent to #company-kpis.')"><Send :size="14" /> Send these to #company-kpis</button>
          <span class="cms-muted">{{ data.dailySummaryEnabled ? 'They also go there by themselves every day.' : 'To send them every day, set SLACK_DAILY_SUMMARY_ENABLED=true.' }}</span>
        </div>
      </section>

      <section class="cms-card">
        <h2>Waits for a person ({{ waiting }})</h2>
        <p class="cms-muted">Your answer is only written down. Paying, paying back and signing you always do yourself: a bot never does that. Escalate sends it to #incidents and #executive-management.</p>
        <p v-if="!data.approvals.length" class="cms-muted">Nothing yet.</p>
        <div v-else class="scroll">
          <table class="cms-table cms-cards">
            <thead><tr><th>What</th><th>Since</th><th>Answer</th><th><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>
              <tr v-for="a in data.approvals" :key="a.id">
                <td><NuxtLink v-if="placeOf(a)" :to="placeOf(a)">{{ a.summary }}</NuxtLink><span v-else>{{ a.summary }}</span><br /><span class="cms-muted">{{ a.category }}{{ a.requiresHumanFinanceApproval ? ', about money' : '' }}</span></td>
                <td data-label="Since">{{ when(a.createdAt) }}</td>
                <td data-label="Answer"><span><span :class="['cms-badge', BADGE[a.status]]">{{ a.status }}</span><template v-if="a.decidedBy"><br /><span class="cms-muted">{{ a.decidedBy }}{{ a.decidedAt ? `, ${when(a.decidedAt)}` : '' }}</span></template></span></td>
                <td><span v-if="a.status === 'pending'" class="acts">
                  <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="run({ action: 'approve', approvalId: a.id }, `Approved: ${a.targetId}.`)">Approve</button>
                  <button type="button" class="btn btn-secondary btn-sm" :disabled="busy" @click="run({ action: 'reject', approvalId: a.id }, `Rejected: ${a.targetId}.`)">Reject</button>
                  <button type="button" class="btn btn-danger btn-sm" :disabled="busy" @click="run({ action: 'escalate', approvalId: a.id }, `Passed on: ${a.targetId}.`)">Escalate</button>
                </span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="cms-card">
        <h2>Send something</h2>
        <form class="send" @submit.prevent="run({ action: 'test', channel }, 'The test arrived in Slack.')">
          <label class="cms-field"><span class="cms-label">Test in a private channel</span><input v-model="channel" class="form-input" maxlength="80" placeholder="Channel ID, or empty for SLACK_CHANNEL_TEST" autocomplete="off" /></label>
          <button type="submit" class="btn btn-secondary" :disabled="busy">Send a test</button>
        </form>
        <form class="send" @submit.prevent="sendIncident">
          <label class="cms-field"><span class="cms-label">Urgent incident</span><input v-model="incident.title" class="form-input" required maxlength="200" placeholder="No data in Dubai" /></label>
          <label class="cms-field"><span class="cms-label">What is known for sure</span><input v-model="incident.detail" class="form-input" maxlength="2000" /></label>
          <button type="submit" class="btn btn-danger" :disabled="busy">Send the incident</button>
        </form>
        <p class="cms-hint">An incident goes to #incidents and #executive-management.</p>
      </section>

      <section class="cms-card">
        <h2>Bots</h2>
        <div class="scroll">
          <table class="cms-table cms-cards">
            <thead><tr><th>Bot</th><th>Only in</th><th>Can send</th><th>Buttons and /telebey</th></tr></thead>
            <tbody>
              <tr v-for="b in data.bots" :key="b.id">
                <td><strong>{{ b.name }}</strong><br /><span class="cms-muted">{{ b.role }}</span></td>
                <td data-label="Only in"><span>{{ b.allowedChannels.map((c) => `#${c}`).join(', ') }}</span></td>
                <td data-label="Can send"><span><span :class="['cms-badge', b.hasToken ? 'published' : 'archived']">{{ b.hasToken ? 'Yes' : 'No token' }}</span><br /><span class="cms-mono cms-muted">{{ b.hasToken && !b.hasDedicatedToken ? 'SLACK_BOT_TOKEN' : b.tokenEnv }}</span></span></td>
                <td data-label="Buttons"><span v-for="s in data.socketMode.filter((x) => x.botId === b.id)" :key="s.botId"><span :class="['cms-badge', s.connected ? 'published' : s.configured ? 'danger' : 'archived']">{{ s.connected ? 'Connected' : s.configured ? 'Not connected' : 'No line' }}</span><br /><span class="cms-muted">{{ s.connected && s.lastConnectedAt ? `since ${when(s.lastConnectedAt)}` : s.lastError || b.appTokenEnv }}</span></span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <dl class="cms-meta">
          <dt>May decide in Slack</dt><dd>{{ data.deciders.join(', ') || 'Nobody' }}</dd>
          <dt>Slack calls the site</dt><dd>{{ data.signingSecretConfigured ? 'Allowed, when it signs with SLACK_SIGNING_SECRET' : 'Off, no SLACK_SIGNING_SECRET' }}</dd>
        </dl>
      </section>

      <section class="cms-card">
        <h2>Channels</h2>
        <ul class="channels">
          <li v-for="c in data.channels" :key="c.key"><strong>#{{ c.key }}</strong><span class="cms-mono cms-muted">{{ c.envName }}</span><span :class="['cms-badge', c.configured ? 'published' : 'archived']">{{ c.configured ? 'Set' : 'Not set' }}</span></li>
        </ul>
      </section>

      <section class="cms-card">
        <h2>Latest messages</h2>
        <p v-if="!data.events.length" class="cms-muted">None yet.</p>
        <div v-else class="scroll">
          <table class="cms-table cms-cards">
            <thead><tr><th>What</th><th>Channel</th><th>When</th><th>Arrived</th></tr></thead>
            <tbody>
              <tr v-for="e in data.events" :key="e.id">
                <td>{{ e.message || e.eventType }}<br /><span class="cms-mono cms-muted">{{ e.eventType }}</span></td>
                <td data-label="Channel">#{{ e.channelKey }}</td>
                <td data-label="When">{{ when(e.createdAt) }}</td>
                <td data-label="Arrived"><span><span :class="['cms-badge', e.ok ? 'published' : 'danger']">{{ e.ok ? 'Yes' : 'No' }}</span></span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
    <p v-else-if="busy" class="cms-muted">Loading…</p>
  </div>
</template>

<style scoped>
h2 { font-size: 1rem; font-weight: 600; margin: 0; }
.todo { margin: 0; padding-inline-start: 1.1rem; list-style: disc; display: grid; gap: 0.4rem; font-size: 0.875rem; overflow-wrap: anywhere; }
.counts { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 1rem; margin: 0; }
.counts dt, .counts small { display: block; font-size: 0.8125rem; color: var(--muted-foreground); }
.counts dd { margin: 0; font-size: 1.375rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.acts { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.scroll { overflow-x: auto; }
.cms-table td { white-space: normal; overflow-wrap: anywhere; vertical-align: top; }
.cms-table .btn, .cms-table .cms-badge { white-space: nowrap; }
.send { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
.send .cms-field { flex: 1 1 16rem; }
.channels { list-style: none; margin: 0; padding: 0; }
.channels li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; padding: 0.55rem 0; border-top: 1px solid var(--border); font-size: 0.875rem; }
.channels .cms-mono { flex: 1; min-width: 0; overflow-wrap: anywhere; }
@media (max-width: 640px) {
  .channels strong { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .channels .cms-mono { order: 1; flex: 0 0 100%; }
}
@media (min-width: 641px) {
  td .acts { justify-content: flex-end; flex-wrap: nowrap; }
}
</style>
