<script setup lang="ts">
import { Cpu, ExternalLink, Receipt, RefreshCw, Server, Smartphone, Wifi } from 'lucide-vue-next';

useHead({ title: 'Telebey ApiGate & Router' });

interface StatusPayload {
  status: string;
  timestamp: string;
  stats: {
    plansTotal: number;
    plansActive: number;
    simsTotal: number;
    simsActive: number;
    subscribersTotal: number;
    subscribersGranted: number;
    profilesTotal: number;
    ordersTotal: number;
    revenueCents: number;
  };
  todo: { unpaid: number; toSend: number; simsShort: number; toSwitchOn: number; expired: number; supplierFailed: number; paymentsToCheck?: number; toDelete: number; homesToCheck?: number; companiesToCheck?: number; incidents?: number; stock: { physical: number; esim: number }; needsStock: boolean };
  setup: { cardPayments: boolean; deliveryPrice: number | null; mustDo: number };
  upstreams: {
    apigate: {
      url: string;
      reachable: boolean;
      statusCode: number | null;
      latencyMs: number | null;
      mode: 'external' | 'embedded';
      docsUrl: string;
      repo: string;
      error: string | null;
    };
    routerDashboard: {
      url: string;
      reachable: boolean;
      statusCode: number | null;
      latencyMs: number | null;
      mode: 'external' | 'embedded';
      core: string;
      repo: string;
      error: string | null;
    };
  };
  recentLogs: Array<{
    id: string;
    actor: string;
    action: string;
    target: string;
    details: string;
    createdAt: string;
  }>;
}

const { site, problem, money } = useTelebey();
const data = ref<StatusPayload | null>(null);
const loading = ref(true);
const error = ref('');

async function load() {
  loading.value = true;
  try {
    data.value = await $fetch<StatusPayload>('/api/telebey/status');
    error.value = '';
  } catch (e) {
    error.value = problem(e);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="cms-page">
    <div class="cms-head">
      <div>
        <h1 class="cms-title"><Server :size="22" /> Telebey ApiGate &amp; Router</h1>
        <p class="cms-desc">
          Live backend control plane for Telebey 5G plans, SIM/eSIM provisioning, and Open5GS Router Dashboard subscribers.
        </p>
      </div>
      <div class="tb-head-actions">
        <a :href="site" target="_blank" rel="noopener" class="btn btn-secondary">
          <ExternalLink :size="15" /> Open Telebey Site
        </a>
        <button type="button" class="btn btn-primary" :disabled="loading" @click="load">
          <RefreshCw :size="15" /> Refresh
        </button>
      </div>
    </div>

    <div v-if="error" class="cms-error" role="alert">{{ error }}</div>
    <p v-if="loading && !data" class="cms-muted">Connecting to Telebey ApiGate…</p>

    <template v-if="data">
      <section class="cms-card tb-todo">
        <h2>To do</h2>
        <ul>
          <li v-if="data.todo.incidents"><NuxtLink to="/telebey/security">Security: {{ data.todo.incidents }} to look at</NuxtLink></li>
          <li v-if="data.todo.needsStock"><NuxtLink to="/telebey/sims">Import SIMs</NuxtLink>. There are none in stock, so paid orders have to wait.</li>
          <li v-if="data.todo.paymentsToCheck"><NuxtLink to="/telebey/orders?show=check">Payments to check: {{ data.todo.paymentsToCheck }}</NuxtLink>. Money came in that doesn’t fit the order.</li>
          <li v-if="data.todo.unpaid"><NuxtLink to="/telebey/orders?show=processing">{{ data.todo.unpaid }} waiting for payment</NuxtLink></li>
          <li v-if="data.todo.simsShort"><NuxtLink to="/telebey/orders?show=paid">SIMs missing for paid orders: {{ data.todo.simsShort }}</NuxtLink></li>
          <li v-if="data.todo.toSend"><NuxtLink to="/telebey/orders?show=paid">{{ data.todo.toSend }} ready to send</NuxtLink></li>
          <li v-if="data.todo.toSwitchOn"><NuxtLink to="/telebey/sims?show=pending">{{ data.todo.toSwitchOn }} {{ data.todo.toSwitchOn === 1 ? 'SIM' : 'SIMs' }} to switch on</NuxtLink></li>
          <li v-if="data.todo.supplierFailed"><NuxtLink to="/telebey/supplier">Went wrong at a supplier: {{ data.todo.supplierFailed }}</NuxtLink>. These need you.</li>
          <li v-if="data.todo.homesToCheck"><NuxtLink to="/telebey/home-internet">Addresses for HomeNet to look at: {{ data.todo.homesToCheck }}</NuxtLink>. The site doesn’t decide these by itself.</li>
          <li v-if="data.todo.companiesToCheck"><NuxtLink to="/telebey/companies">Companies to look at: {{ data.todo.companiesToCheck }}</NuxtLink>. The site doesn’t decide these by itself.</li>
          <li v-if="data.todo.toDelete"><NuxtLink to="/telebey/customers">{{ data.todo.toDelete }} asked to delete their account</NuxtLink>. The app promises it within 30 days.</li>
          <li v-if="data.todo.expired"><NuxtLink to="/telebey/sims?show=expired">Plans that ended: {{ data.todo.expired }}</NuxtLink></li>
          <li v-if="!data.setup.cardPayments">Card payment is off. Set the Stripe keys and the delivery price on the server.</li>
          <li v-if="data.setup.mustDo"><NuxtLink to="/telebey/golive">Before you go live: {{ data.setup.mustDo }}</NuxtLink></li>
        </ul>
        <p class="cms-muted">In stock: SIM cards {{ data.todo.stock.physical }}, eSIMs {{ data.todo.stock.esim }}.</p>
      </section>

      <div class="tb-kpis">
        <NuxtLink to="/telebey/plans" class="cms-card tb-kpi">
          <span class="tb-kpi-lbl"><Wifi :size="15" /> Active Plans</span>
          <strong class="tb-kpi-val">{{ data.stats.plansActive }} / {{ data.stats.plansTotal }}</strong>
          <span class="cms-muted">Synced to {{ site }}/plans</span>
        </NuxtLink>
        <NuxtLink to="/telebey/sims" class="cms-card tb-kpi">
          <span class="tb-kpi-lbl"><Smartphone :size="15" /> Active SIMs / eSIMs</span>
          <strong class="tb-kpi-val">{{ data.stats.simsActive }} / {{ data.stats.simsTotal }}</strong>
          <span class="cms-muted">Provisioned via ApiGate</span>
        </NuxtLink>
        <NuxtLink to="/telebey/router" class="cms-card tb-kpi">
          <span class="tb-kpi-lbl"><Cpu :size="15" /> Open5GS Subscribers</span>
          <strong class="tb-kpi-val">{{ data.stats.subscribersGranted }} / {{ data.stats.subscribersTotal }}</strong>
          <span class="cms-muted">{{ data.stats.profilesTotal }} 5G core profiles</span>
        </NuxtLink>
        <NuxtLink to="/telebey/orders" class="cms-card tb-kpi">
          <span class="tb-kpi-lbl"><Receipt :size="15" /> Orders &amp; Revenue</span>
          <strong class="tb-kpi-val">{{ money(data.stats.revenueCents) }}</strong>
          <span class="cms-muted">{{ data.stats.ordersTotal }} customer orders</span>
        </NuxtLink>
      </div>

      <div class="tb-services">
        <article class="cms-card tb-svc">
          <div class="tb-svc-top">
            <div>
              <strong>Telebey ApiGate</strong>
              <p class="cms-muted">Plans, SIM/eSIM activation, subscriptions, usage &amp; billing API</p>
            </div>
            <span class="tb-pill ok">
              {{ data.upstreams.apigate.reachable ? 'External Live' : 'Embedded Live' }}
            </span>
          </div>
          <div class="tb-kv">
            <span>Site API Endpoint</span>
            <code>{{ site }}/api/telebey</code>
          </div>
          <div class="tb-kv">
            <span>External NestJS Probe</span>
            <code>{{ data.upstreams.apigate.url }} ({{ data.upstreams.apigate.reachable ? `${data.upstreams.apigate.latencyMs}ms` : 'fallback active' }})</code>
          </div>
          <div class="tb-kv">
            <span>Source Repository</span>
            <a :href="data.upstreams.apigate.repo" target="_blank" rel="noopener">TelebeyISP/ApiGate</a>
          </div>
        </article>

        <article class="cms-card tb-svc">
          <div class="tb-svc-top">
            <div>
              <strong>ISP Router Dashboard (Open5GS)</strong>
              <p class="cms-muted">5G Core Subscriber Auth (IMSI/K/OPc/AMF), Slices, APN &amp; QoS Profiles</p>
            </div>
            <span class="tb-pill ok">
              {{ data.upstreams.routerDashboard.reachable ? 'External Live' : 'Embedded Live' }}
            </span>
          </div>
          <div class="tb-kv">
            <span>Core Engine</span>
            <code>{{ data.upstreams.routerDashboard.core }}</code>
          </div>
          <div class="tb-kv">
            <span>External WebUI Probe</span>
            <code>{{ data.upstreams.routerDashboard.url }} ({{ data.upstreams.routerDashboard.reachable ? `${data.upstreams.routerDashboard.latencyMs}ms` : 'fallback active' }})</code>
          </div>
          <div class="tb-kv">
            <span>Source Repository</span>
            <a :href="data.upstreams.routerDashboard.repo" target="_blank" rel="noopener">TelebeyISP/isp.router-dashboard</a>
          </div>
        </article>
      </div>

      <section class="cms-card tb-logs">
        <div class="tb-logs-head">
          <h2>Recent ApiGate &amp; Router Audit Trail</h2>
          <span class="cms-muted">Last {{ data.recentLogs.length }} events</span>
        </div>
        <div class="tb-table-wrap">
          <table class="tb-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Target</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="log in data.recentLogs" :key="log.id">
                <td class="mono">{{ new Date(log.createdAt).toLocaleString() }}</td>
                <td><span class="tb-tag">{{ log.action }}</span></td>
                <td>{{ log.actor }}</td>
                <td class="mono">{{ log.target }}</td>
                <td>{{ log.details }}</td>
              </tr>
              <tr v-if="data.recentLogs.length === 0">
                <td colspan="5" class="cms-muted">No audit entries yet.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.tb-todo a { font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.tb-todo { margin-bottom: 1.25rem; }
.tb-todo h2 { margin: 0 0 0.5rem; font-size: 1.05rem; }
.tb-todo ul { margin: 0 0 0.6rem; padding-inline-start: 1.1rem; }
.tb-head-actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }
.tb-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 1rem; margin-bottom: 1.25rem; }
.tb-kpi { display: grid; gap: 0.35rem; text-decoration: none; color: inherit; transition: border-color 0.15s; }
.tb-kpi:hover { border-color: var(--color-primary, #1877f2); }
.tb-kpi-lbl { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.82rem; font-weight: 600; color: var(--color-text-muted, #64748b); }
.tb-kpi-val { font-size: 1.7rem; line-height: 1.15; font-variant-numeric: tabular-nums; }
.tb-services { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1rem; margin-bottom: 1.25rem; }
.tb-svc { display: grid; gap: 0.75rem; }
.tb-svc-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; }
.tb-pill { padding: 0.2rem 0.65rem; border-radius: 999px; font-size: 0.75rem; font-weight: 700; white-space: nowrap; }
.tb-pill.ok { background: #dcfce7; color: #166534; }
.tb-kv { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; font-size: 0.84rem; padding-top: 0.45rem; border-top: 1px solid var(--color-border, #e5e7eb); }
.tb-kv code { font-size: 0.78rem; background: var(--color-bg-subtle, #f3f4f6); padding: 0.15rem 0.45rem; border-radius: 6px; }
.tb-logs { display: grid; gap: 0.9rem; }
.tb-logs-head { display: flex; justify-content: space-between; align-items: center; }
.tb-logs-head h2 { margin: 0; font-size: 1.05rem; }
.tb-table-wrap { overflow-x: auto; }
.tb-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tb-table th, .tb-table td { text-align: left; padding: 0.6rem 0.65rem; border-bottom: 1px solid var(--color-border, #e5e7eb); }
.tb-table th { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748b); }
.tb-tag { display: inline-block; padding: 0.15rem 0.5rem; border-radius: 6px; background: #eff6ff; color: #1d4ed8; font-weight: 700; font-size: 0.72rem; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.78rem; }
</style>
