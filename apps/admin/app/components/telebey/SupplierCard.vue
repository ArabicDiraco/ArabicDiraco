<script setup lang="ts">
/** One supplier: whether we buy there, how much money and how many packages there are, and what needs somebody. */
const props = defineProps<{ account: SupplierAccount; several: boolean; busy: boolean }>();
const emit = defineEmits<{ settings: []; change: [body: Record<string, unknown>, done: string] }>();
const { money } = useTelebey();

const lines = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'line' : 'lines'}`;

const facts = computed(() => {
  const a = props.account;
  const { packages: p, reports: r, wallet: w } = a;
  const amount = w && (w.currency === 'USD' ? money(w.cents) : `${(w.cents / 100).toFixed(2)} ${w.currency}`);
  return [
    { name: 'Money', text: amount ? `${amount} ${a.live ? 'in the wallet' : 'of play money'}, seen ${moment(w!.at)}` : a.tellsMoney ? 'Not seen yet' : `${a.label} doesn’t say how much is left. You hear it as soon as an order can’t be paid.` },
    { name: 'Packages', text: p.reading ? 'Being read right now…' : p.count ? `${p.count.toLocaleString()}, read ${moment(p.readAt!)}` : 'Not read yet' },
    { name: 'Customers', text: a.lines ? `${lines(a.lines)} in use` : 'No lines in use' },
    {
      name: 'Reports',
      text: r.last ? `The last one came in ${moment(r.last)}`
        : !r.reachable ? 'They start once the site has its own address with https'
        : r.ready ? 'Ready. None came in yet'
        : r.byItself ? 'Being arranged' : `Not yet, because ${a.label} needs your address first. See Settings`,
    },
    ...(a.counter && !a.counter.unit && a.lines ? [{ name: 'Data used', text: `Shows as soon as Telebey knows what ${a.label} counts` }] : []),
  ];
});
</script>

<template>
  <section class="cms-card" :aria-label="account.label">
    <h2>
      {{ account.label }}
      <span v-if="!account.connected" class="cms-badge archived">Not connected</span>
      <template v-else>
        <span :class="['cms-badge', account.sells ? 'published' : 'archived']">{{ account.sells ? 'You buy here' : 'Switched off' }}</span>
        <span v-if="!account.live" class="cms-badge changed">Test account</span>
        <span v-if="several && account.place === 0" class="cms-badge">First choice</span>
      </template>
    </h2>

    <div v-if="account.problem" class="cms-error">{{ account.problem }}</div>
    <div v-if="account.sells && account.empty" class="cms-error">There isn’t enough money at {{ account.label }}, so customers who paid may be waiting. Add money there, and the orders go on by themselves.</div>
    <div v-if="account.left" class="cms-warning">{{ lines(account.left) }} of customers {{ account.left === 1 ? 'is' : 'are' }} still at your live account, and nobody can check or block {{ account.left === 1 ? 'it' : 'them' }} while the test account is connected.</div>

    <template v-if="account.connected">
      <dl class="cms-meta">
        <template v-for="f in facts" :key="f.name"><dt>{{ f.name }}</dt><dd>{{ f.text }}</dd></template>
      </dl>
      <p v-if="account.cantBlock" class="cms-muted">{{ account.cantBlock }}</p>
      <p v-if="!account.live" class="cms-muted">Nothing is charged, and its eSIMs aren’t for customers. Buy one yourself to see that all goes well, and then fill in the keys of your live account.</p>
    </template>
    <p v-else class="cms-muted">Fill in the keys that {{ account.label }} gave you. Start with a test account, so you can try everything first.</p>

    <div class="cms-actions">
      <button type="button" :class="['btn', account.connected ? 'btn-secondary' : 'btn-primary']" :disabled="busy" @click="emit('settings')">{{ account.connected ? 'Settings' : `Connect ${account.label}` }}</button>
      <template v-if="account.connected">
        <button v-if="!account.sells" type="button" class="btn btn-primary" :disabled="busy" @click="emit('change', { on: true }, `New eSIMs are bought at ${account.label} again.`)">Buy here again</button>
        <button v-else-if="!account.fixed" type="button" class="btn btn-secondary" :disabled="busy" @click="emit('change', { on: false }, `No new eSIMs are bought at ${account.label}. The lines it has are still looked after.`)">Stop buying here</button>
        <button v-if="several && account.sells && account.place > 0 && !account.fixed" type="button" class="btn btn-secondary" :disabled="busy" @click="emit('change', { first: true }, `${account.label} is your first choice now.`)">Make this the first choice</button>
      </template>
    </div>
  </section>
</template>

<style scoped>
h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; font-size: 1.0625rem; font-weight: 600; margin: 0; }
p { margin: 0; }
.cms-meta { margin: 0; font-size: 0.875rem; }
.cms-meta dd { margin: 0; }
.cms-actions { margin-top: auto; }
</style>
