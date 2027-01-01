<script lang="ts">
  import { comma, l, t } from '$lib/i18n';
  import type { TelebeyPlan } from '$lib/data/telebey';

  /** A plan drawn as the thing you actually get: a SIM card. */
  export let plan: TelebeyPlan;
  export let features = true;
</script>

<article class="sim sim-shape {plan.tone}">
  <div class="top">
    <h3>{$t(plan.name)}</h3>
    {#if plan.popular}<span class="pick">{$t('Our pick')}</span>{/if}
  </div>
  <div class="data">{$t(plan.data)}</div>
  <p class="desc">{$t(plan.description)}</p>

  {#if plan.countries?.length}<p class="desc">{$t('Works in')} {plan.countries.length > 3 ? $t('{n} countries', { n: plan.countries.length }) : plan.countries.map((c) => $t(c)).join($comma)}</p>{/if}

  {#if features}
    <ul>
      {#each plan.features as f}<li>{$t(f)}</li>{/each}
    </ul>
  {/if}

  <div class="bottom">
    <svg class="chip" viewBox="0 0 76 60" width="76" height="60" aria-hidden="true">
      <rect x="2" y="2" width="72" height="56" rx="11" fill="#fff" stroke="#10203a" stroke-width="4" />
      <path d="M26 2v56M50 2v56M2 30h24M50 30h24" stroke="#10203a" stroke-width="4" fill="none" />
    </svg>
    <div class="price"><strong>${plan.price}</strong> {$t('for {n} days', { n: plan.days ?? 30 })}</div>
  </div>
  <a class="btn btn--ink btn--wide" href={$l(`/cart?add=${plan.id}`)} rel="nofollow">{$t('Choose {name}', { name: $t(plan.name) })}</a>
</article>

<style>
  .sim { display: flex; flex-direction: column; padding: 1.6rem; color: var(--ink); height: 100%; }
  .yellow { background: var(--yellow); }
  .coral { background: #ff8a6e; }
  .mint { background: #5fd6b4; }
  .blue { background: #7cc2f8; }
  .top { padding-right: 2.25rem; min-height: 3.4rem; }
  h3 { font-size: 1.35rem; }
  .pick { font-weight: 700; font-size: 0.97rem; }
  .data { margin-top: 0.35rem; font-family: var(--font-display); font-weight: 900; font-size: clamp(3rem, 5vw, 3.9rem); line-height: 1; letter-spacing: -0.035em; }
  .desc { margin-top: 0.7rem; }
  ul { margin: 1.1rem 0 0; padding: 0; list-style: none; }
  li { padding: 0.45rem 0; border-top: 1.5px solid rgb(16 32 58 / 0.25); }
  .bottom { margin-top: auto; padding: 1.5rem 0 1.1rem; display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; }
  .price { font-weight: 600; text-align: end; line-height: 1.2; }
  .sim > .btn { padding-inline: 0.5rem; }
  .price strong { display: block; margin-bottom: 0.25rem; font-family: var(--font-display); font-weight: 900; font-size: 2.5rem; line-height: 0.9; letter-spacing: -0.03em; }
</style>
