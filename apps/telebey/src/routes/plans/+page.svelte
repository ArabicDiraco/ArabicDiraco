<script lang="ts">
  import { comma, l, t, tx } from '$lib/i18n';
  import { swipeRow } from '$lib/swipeRow';
  import MarketNote from '$lib/components/MarketNote.svelte';
  import PlansHeroBg from '$lib/components/PlansHeroBg.svelte';
  import PlanSim from '$lib/components/PlanSim.svelte';
  import type { TelebeyPlan } from '$lib/data/telebey';
  import type { PageData } from './$types';

  export let data: PageData;

  const KINDS = [['', tx('All')], ['local', tx('Local')], ['regional', tx('Regional')], ['global', tx('Global')], ['unlimited', tx('Unlimited')]];
  const REGIONS = [
    { id: '', label: tx('All destinations') },
    { id: 'uae', label: tx('UAE') },
    { id: 'saudi', label: tx('Saudi Arabia') },
    { id: 'gcc', label: tx('GCC') },
    { id: 'europe', label: tx('Europe') },
    { id: 'global', label: tx('Travel / Global') }
  ] as const;

  const GCC_COUNTRIES = ['united arab emirates', 'saudi arabia', 'qatar', 'kuwait', 'bahrain', 'oman'];
  const EUROPE_COUNTRIES = ['united kingdom', 'france', 'germany', 'netherlands', 'spain', 'italy', 'switzerland', 'austria', 'belgium', 'portugal', 'greece', 'sweden'];

  let region = '';
  let kind = '';
  let amount = '';
  let country = '';
  let sort = '';
  let comparing = false;

  const matchesRegion = (p: TelebeyPlan, r: string): boolean => {
    if (!r) return true;
    const text = `${p.id} ${p.code} ${p.name} ${p.description} ${(p.countries ?? []).join(' ')}`.toLowerCase();
    const list = (p.countries ?? []).map((c) => c.toLowerCase());
    if (r === 'uae') return text.includes('uae') || list.some((c) => c.includes('united arab emirates')) || p.coverage === 'global';
    if (r === 'saudi') return text.includes('saudi') || list.some((c) => c.includes('saudi arabia')) || p.coverage === 'global';
    if (r === 'gcc') return text.includes('gcc') || list.some((c) => GCC_COUNTRIES.includes(c)) || p.coverage === 'global';
    if (r === 'europe') return text.includes('europe') || list.some((c) => EUROPE_COUNTRIES.includes(c)) || p.coverage === 'global';
    if (r === 'global') return p.coverage === 'global';
    return true;
  };

  const isUnlimited = (p: TelebeyPlan) => (p.limitMb ?? 0) < 0;
  $: kinds = KINDS.filter(([k]) => !k || data.plans.some((p) => (k === 'unlimited' ? isUnlimited(p) : p.coverage === k)));
  $: amounts = [...new Map(data.plans.filter((p) => !isUnlimited(p)).sort((a, b) => (a.limitMb ?? 0) - (b.limitMb ?? 0)).map((p) => [String(p.limitMb), p.data]))];
  $: hasCountries = data.plans.some((p) => p.countries?.length);
  $: wanted = country.trim().toLowerCase();
  $: visible = data.plans
    .filter((p) => matchesRegion(p, region))
    .filter((p) => !kind || (kind === 'unlimited' ? isUnlimited(p) : p.coverage === kind))
    .filter((p) => !amount || String(p.limitMb) === amount)
    .filter((p) => !wanted || p.countries?.some((c) => c.toLowerCase().includes(wanted) || $t(c).toLowerCase().includes(wanted)) || p.name.toLowerCase().includes(wanted))
    .sort((a, b) => (sort === 'price' ? a.price - b.price : sort === 'data' ? size(b) - size(a) : 0));
  const size = (p: TelebeyPlan) => (isUnlimited(p) ? Infinity : (p.limitMb ?? 0));
  const perGb = (p: TelebeyPlan) => (isUnlimited(p) || !p.limitMb ? '' : `$${(p.price / (p.limitMb / 1024)).toFixed(2)}`);
</script>

<svelte:head>
  <title>{$t('eSIM Packages — UAE, Saudi Arabia, GCC & Europe | Telebey')}</title>
  <meta name="description" content={$t('Telebey eSIM packages for UAE, Saudi Arabia, GCC, Europe and global travel. Instant QR install with Stripe checkout.')} />
</svelte:head>

<section class="page-head plans-hero">
  <PlansHeroBg />
  <div class="tb-container plans-hero-content">
    <div class="plans-hero-copy">
      <h1>{$t('eSIM Packages')}</h1>
      <p>{$t('Choose a package for UAE, Saudi Arabia, GCC, Europe or global travel. Instant eSIM QR delivery after checkout with no contract.')}</p>
    </div>
  </div>
</section>

<section class="section">
  <div class="tb-container">
    <MarketNote />
    {#if data.plans.length > 0}
      <h2 class="sr-only">{$t('Plans')}</h2>
      <div class="chips region-chips swipe-row" role="group" aria-label={$t('Destination region')} use:swipeRow={region}>
        {#each REGIONS as r (r.id)}
          <button type="button" aria-pressed={region === r.id} on:click={() => (region = r.id)}>{$t(r.label)}</button>
        {/each}
      </div>
      <div class="filters">
        {#if kinds.length > 2}
          <div class="chips swipe-row" role="group" aria-label={$t('Kind of plan')} use:swipeRow={kind}>
            {#each kinds as [k, name]}<button type="button" aria-pressed={kind === k} on:click={() => (kind = k)}>{$t(name)}</button>{/each}
          </div>
        {/if}
        {#if hasCountries}<input class="input search-input" type="search" placeholder={$t('Search a country')} aria-label={$t('Search a country')} bind:value={country} />{/if}
        <div class="filter-controls swipe-row">
          {#if amounts.length > 1}
            <select class="input" aria-label={$t('Data')} bind:value={amount}>
              <option value="">{$t('Any amount of data')}</option>
              {#each amounts as [mb, name]}<option value={mb}>{$t(name)}</option>{/each}
            </select>
          {/if}
          <select class="input" aria-label={$t('Sort')} bind:value={sort}>
            <option value="">{$t('Our order')}</option>
            <option value="price">{$t('Lowest price first')}</option>
            <option value="data">{$t('Most data first')}</option>
          </select>
          <button type="button" class="btn btn--soft btn--small" aria-pressed={comparing} on:click={() => (comparing = !comparing)}>{comparing ? $t('Show as cards') : $t('Compare')}</button>
        </div>
      </div>
      {#if visible.length === 0}
        <p>{$t('No plan matches this. Try another country or amount.')}</p>
      {:else if comparing}
        <div class="table">
          <table>
            <thead><tr><th scope="col">{$t('Plan')}</th><th scope="col">{$t('Data')}</th><th scope="col">{$t('Runs for')}</th><th scope="col">{$t('Price')}</th><th scope="col">{$t('Per GB')}</th><th scope="col">{$t('Works in')}</th><th></th></tr></thead>
            <tbody>
              {#each visible as p (p.id)}
                <tr>
                  <th scope="row">{$t(p.name)}</th><td>{$t(p.data)}</td><td>{$t('{n} days', { n: p.days ?? 30 })}</td><td>${p.price}</td><td>{perGb(p) || '–'}</td>
                  <td>{p.countries?.length ? p.countries.map((c) => $t(c)).join($comma) : $t(KINDS.find(([k]) => k === p.coverage)?.[1])}</td>
                  <td><a class="btn btn--small" href={$l(`/cart?add=${p.id}`)} rel="nofollow" aria-label={$t('Choose {name}', { name: $t(p.name) })}>{$t('Choose')}</a></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
      <div class="grid" class:even={visible.length % 4 === 0}>
        {#each visible as plan (plan.id)}
          <PlanSim {plan} />
        {/each}
      </div>
      {/if}
    {:else}
      <div class="message">
        <img src="/stickers/typing.svg" alt="" />
        <h2>{$t('New plans are on the way')}</h2>
        <p>{$t('There’s nothing to order right now. Message us and we’ll help you find a line.')}</p>
        <a class="btn" href={$l('/mail')}>{$t('Message support')}</a>
      </div>
    {/if}

    <dl>
      <div><dt>{$t('Already have your SIM?')}</dt><dd><a class="link" href={$l('/activate')}>{$t('Switch it on')}</a></dd></div>
      <div><dt>{$t('Running low on data?')}</dt><dd><a class="link" href={$l('/manage-data')}>{$t('Top up your line')}</a></dd></div>
      <div><dt>{$t('Want internet at home too?')}</dt><dd><a class="link" href={$l('/homenet')}>{$t('Check your address')}</a></dd></div>
      <div><dt>{$t('Ordering for a team?')}</dt><dd><a class="link" href={$l('/business')}>{$t('Work out the monthly total')}</a></dd></div>
    </dl>
  </div>
</section>

<style>
  .plans-hero {
    position: relative;
    overflow: hidden;
    background: #f3e0c2;
    min-height: clamp(320px, 36vw, 430px);
    display: flex;
    align-items: center;
  }
  .plans-hero-content {
    position: relative;
    z-index: 2;
  }
  .plans-hero-copy {
    max-width: 34rem;
  }
  .plans-hero-copy h1,
  .plans-hero-copy p {
    color: #1c2938;
  }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 1.25rem; }
  .grid.even { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  @media (max-width: 1100px) { .grid.even { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 640px) { .grid.even { grid-template-columns: minmax(0, 1fr); } }
  .region-chips { margin-bottom: 0.75rem; }
  .filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; margin-bottom: 1.5rem; }
  .filter-controls { display: contents; }
  .filters .input { width: auto; max-width: 100%; min-height: 2.6rem; padding-block: 0.3rem; }
  @media (max-width: 860px) {
    .filters { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.55rem; }
    .filters .search-input { width: 100%; }
    .filter-controls { display: flex; align-items: center; gap: 0.5rem; }
    .filter-controls .btn { white-space: nowrap; }
  }
  .table { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 0.8rem 0.9rem 0.8rem 0; border-bottom: 1.5px solid var(--line); text-align: start; }
  th { color: var(--ink); white-space: nowrap; }
  dl { margin: 3rem 0 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 1.5rem; }
  dt { font-family: var(--font-display); font-weight: 700; font-size: 1.2rem; color: var(--ink); }
  dd { margin: 0.3rem 0 0; }
  @media (max-width: 760px) { dl { grid-template-columns: 1fr; } }
</style>
