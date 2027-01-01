<script lang="ts">
  import { createEventDispatcher, onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { alike } from '$lib/alike';
  import { CITIES } from '$lib/data/cities';
  import { comma, l, lang, t } from '$lib/i18n';
  import { post } from '$lib/post';
  import { regionName } from '$lib/region';

  /** First the area, which everybody can look up. Then the address itself: the answer and the place are for who signs in. */
  export let areas: { id: string; country: string; city: string; name: string; status: string }[];
  export let countries: string[];
  /** There is a package with a price. Until then everybody waits. */
  export let onSale: boolean;
  /** Companies this member orders for. */
  export let companies: { id: string; name: string }[] = [];
  export let signedIn: boolean;

  const dispatch = createEventDispatcher<{ done: { id: string } }>();
  const KEPT = 'telebey-homenet';

  let country = countries[0] ?? 'AE';
  let city = CITIES[country] ? 'Dubai' : '';
  let area = '';
  let kind: 'apartment' | 'villa' | 'office' = 'apartment';
  let building = '';
  let unit = '';
  let businessId = '';
  let looked = false;
  let busy = false;
  let error = '';
  let answer: HTMLElement | undefined;

  $: same = (typed: string, name: string) => alike(typed) === alike(name) || alike(typed) === alike($t(name));
  $: here = areas.filter((a) => a.country === country && same(city, a.city));
  $: found = here.find((a) => a.name && same(area, a.name)) ?? here.find((a) => !a.name) ?? null;
  $: verdict = found?.status === 'closed' ? 'no' : found?.status === 'open' && onSale ? 'yes' : 'later';
  $: cities = [...new Set([...(CITIES[country] ?? []), ...areas.filter((a) => a.country === country).map((a) => a.city)])];
  $: place = [found?.name ? $t(found.name) : area.trim(), $t(found?.city ?? city)].filter(Boolean).join($comma);

  function newCountry() {
    city = CITIES[country]?.[0] ?? '';
    area = '';
  }
  async function look() {
    if (alike(area).length < 2 || alike(city).length < 2) return;
    looked = true;
    error = '';
    await tick();
    answer?.focus({ preventScroll: true });
    answer?.scrollIntoView({ block: innerWidth > 860 ? 'nearest' : 'start' });
  }

  async function check() {
    if (busy) return;
    const ask = { country, city, area: area.trim(), ...(found ? { areaId: found.id } : {}), kind, building: building.trim(), unit: unit.trim(), ...(businessId ? { businessId } : {}) };
    if (!signedIn) {
      // What they typed waits here until they are back.
      try { sessionStorage.setItem(KEPT, JSON.stringify(ask)); } catch { /* private browsing: they type it again */ }
      await goto($l('/login?next=/homenet'));
      return;
    }
    busy = true;
    error = '';
    const res = await post<{ home: { id: string } }>('/api/telebey/homenet', ask);
    busy = false;
    if (res.status === 401) return void goto($l('/login?next=/homenet'));
    if (res.error || !res.body.home) error = res.error;
    else dispatch('done', { id: res.body.home.id });
  }

  onMount(() => {
    let kept: string | null = null;
    try { kept = sessionStorage.getItem(KEPT); if (signedIn) sessionStorage.removeItem(KEPT); } catch { /* nothing was kept */ }
    if (!kept) return;
    try {
      const was = JSON.parse(kept);
      ({ country = country, city = city, area = '', kind = 'apartment', building = '', unit = '' } = was);
      looked = !!area;
      if (signedIn && building) void check();
    } catch { /* not ours */ }
  });
</script>

<form on:submit|preventDefault={looked ? check : look}>
  {#if !looked}
    {#if countries.length > 1}
      <label class="field">{$t('Country')}
        <select class="input" bind:value={country} on:change={newCountry}>{#each countries as c (c)}<option value={c}>{regionName(c, $lang)}</option>{/each}</select>
      </label>
    {/if}
    <div class="pair">
      <label class="field">{$t('City')}
        {#if CITIES[country]}
          <select class="input" bind:value={city}>{#each cities as c (c)}<option value={c}>{$t(c)}</option>{/each}</select>
        {:else}
          <input class="input" list="homenet-cities" autocomplete="address-level2" maxlength="60" required bind:value={city} />
          <datalist id="homenet-cities">{#each cities as c (c)}<option value={$t(c)}></option>{/each}</datalist>
        {/if}
      </label>
      <label class="field">{$t('Area')}
        <input class="input" list="homenet-areas" autocomplete="off" maxlength="80" minlength="2" required placeholder={$t('Al Barsha')} bind:value={area} />
        <datalist id="homenet-areas">{#each here.filter((a) => a.name) as a (a.id)}<option value={$t(a.name)}></option>{/each}</datalist>
      </label>
    </div>
    <button type="submit" class="btn btn--ink btn--wide">{$t('Check my area')}</button>
  {:else}
    <div class="answer" class:yes={verdict === 'yes'} tabindex="-1" bind:this={answer}>
      <strong>
        {#if verdict === 'yes'}{$t('HomeNet works in {area}.', { area: place })}
        {:else if verdict === 'no'}{$t('HomeNet doesn’t work in {area}.', { area: place })}
        {:else}{$t('We’re not in {area} yet.', { area: place })}{/if}
      </strong>
      <p>
        {#if verdict === 'yes'}{$t('Now your own address. When there’s room, we keep a place for you.')}
        {:else if verdict === 'no'}{$t('A plan for your phone does. You can share it with your laptop.')}
        {:else}{$t('Get in line. You hear it as soon as we can come, and whoever asked first goes first.')}{/if}
      </p>
      <button type="button" class="link" on:click={() => (looked = false)}>{$t('Another area')}</button>
    </div>
    {#if verdict === 'no'}
      <a class="btn btn--ink btn--wide" href={$l('/plans')}>{$t('See plans')}</a>
    {:else}
      <fieldset class="chips">
        <legend class="sr-only">{$t('What kind of home?')}</legend>
        {#each [['apartment', $t('Apartment')], ['villa', $t('Villa')], ['office', $t('Office')]] as [value, name] (value)}
          <label class:on={kind === value}><input type="radio" name="kind" {value} bind:group={kind} />{name}</label>
        {/each}
      </fieldset>
      <div class="pair wide-first">
        <label class="field">{kind === 'villa' ? $t('Street and number') : $t('Building')}<input class="input" autocomplete="address-line1" maxlength="100" required bind:value={building} /></label>
        <label class="field">{kind === 'apartment' ? $t('Apartment') : $t('Unit')}<input class="input" autocomplete="address-line2" maxlength="30" required={kind === 'apartment'} bind:value={unit} /></label>
      </div>
      {#if companies.length > 0}
        <label class="field">{$t('Who pays?')}
          <select class="input" bind:value={businessId}><option value="">{$t('I do')}</option>{#each companies as c (c.id)}<option value={c.id}>{c.name}</option>{/each}</select>
        </label>
      {/if}
      <button type="submit" class="btn btn--ink btn--wide" disabled={busy}>
        {#if busy}{$t('Checking…')}
        {:else if !signedIn}{verdict === 'yes' ? $t('Sign in and check my address') : $t('Sign in and get in line')}
        {:else}{verdict === 'yes' ? $t('Check my address') : $t('Get in line')}{/if}
      </button>
    {/if}
  {/if}
  {#if error}<p class="alert alert--err" role="alert">{error}</p>{/if}
</form>

<style>
  form { display: grid; gap: 0.85rem; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 0.7rem; }
  .pair.wide-first { grid-template-columns: 1.7fr 1fr; }
  .field { min-width: 0; align-content: start; }
  select.input { padding-inline-end: 0.4rem; text-overflow: ellipsis; }
  .answer { padding: 0.9rem 1rem; border-radius: var(--r-m); background: var(--pale); color: var(--ink); }
  .answer.yes { background: #d2f4ea; }
  .answer:focus { outline: none; }
  .answer strong { display: block; font-family: var(--font-display); font-weight: 800; font-size: 1.25rem; line-height: 1.2; overflow-wrap: anywhere; }
  .answer p { margin: 0.3rem 0 0.35rem; }
  .answer .link { padding: 0; border: 0; background: none; color: var(--ink); }
  fieldset { margin: 0; padding: 0; border: 0; }
  .chips label { position: relative; display: grid; place-items: center; min-height: 2.6rem; padding: 0.35rem 1.1rem; border-radius: 99px; background: var(--pale); color: var(--ink); font-weight: 600; white-space: nowrap; cursor: pointer; }
  .chips label:hover { background: #d3e8fc; }
  .chips label.on { background: var(--ink); color: #fff; }
  .chips label:focus-within { outline: 3px solid var(--blue); outline-offset: 2px; }
  .chips input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
</style>
