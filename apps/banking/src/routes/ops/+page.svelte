<script lang="ts">
  import Amount from '$lib/components/Amount.svelte';
  import { translator, type Key } from '$lib/i18n';

  let { data } = $props();
  const t = $derived(translator(data.lang));
  const s = $derived(data.summary);
  const tiles = $derived(
    [
      ['ops.customers', s.customers, '/ops/customers'],
      ['ops.active', s.activeCustomers, '/ops/customers?status=active'],
      ['ops.pendingVerification', s.pendingVerification, '/ops/customers?status=pending'],
      ['ops.openCases', s.openCases, '/ops/cases'],
      ['ops.highCases', s.highSeverityCases, '/ops/cases'],
      ['ops.inReview', s.transfersInReview, '/ops/transfers?status=compliance_review'],
      ['ops.processing', s.transfersProcessing, '/ops/transfers?status=processing']
    ] as [Key, number, string][]
  );
</script>

<div class="grid tiles">
  {#each tiles as [key, value, href]}
    <a class="ad-card" {href}><p class="ad-kicker">{t(key)}</p><span class="big num">{value}</span></a>
  {/each}
</div>
<section class="ad-band">
  <p class="ad-kicker">{t('ops.funds')}</p>
  <div class="row" style="gap: 1.5rem">
    {#each s.customerFunds as f}<span class="big"><Amount amount={f.available} currency={f.currency} /></span>{/each}
  </div>
</section>

<style>
  .tiles {
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
  }
</style>
