<script lang="ts">
  import { date, t } from '$lib/i18n';
  import { ago, daysLeft, gb } from '$lib/usage';

  /** How much is left on one line, and when that was last measured. */
  export let sim: {
    dataUsedMb: number; planDataLimitMb: number | null; expiresAt: string | null;
    usageAt: string | null; country: string; network: string;
  };
  export let big = false;

  $: limit = sim.planDataLimitMb;
  $: limited = limit !== null && limit > 0;
  $: left = limited ? Math.max(0, (limit ?? 0) - sim.dataUsedMb) : 0;
  $: pct = limited ? Math.min(100, Math.round((sim.dataUsedMb / (limit ?? 1)) * 100)) : 0;
</script>

<div class="usage" class:big>
  {#if !sim.usageAt}
    <div class="number">{limited ? `${gb(limit ?? 0)} GB` : $t('Unlimited')}</div>
    <p>{$t('Your use shows here after the first reading.')}</p>
  {:else if limited}
    <div class="number">{$t('{left} GB left', { left: gb(left) })}</div>
    <div class="meter" role="meter" aria-label={$t('Data used')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct}>
      <span style="width:{pct}%"></span>
    </div>
    <p>{$t('{used} of {total} GB used', { used: gb(sim.dataUsedMb), total: gb(limit ?? 0) })}</p>
  {:else}
    <div class="number">{$t('{used} GB used', { used: gb(sim.dataUsedMb) })}</div>
    {#if limit !== null}<p>{$t('No limit on this plan')}</p>{/if}
  {/if}
  <dl>
    {#if sim.expiresAt}
      <div><dt>{$t('Runs until')}</dt><dd>{$date(sim.expiresAt)}</dd></div>
      <div><dt>{$t('Days left')}</dt><dd>{daysLeft(sim.expiresAt)}</dd></div>
    {/if}
    {#if sim.country}<div><dt>{$t('Last seen in')}</dt><dd>{$t(sim.country)}</dd></div>{/if}
    {#if sim.network}<div><dt>{$t('Network')}</dt><dd><bdi>{sim.network}</bdi></dd></div>{/if}
    {#if sim.usageAt}<div><dt>{$t('Data updated')}</dt><dd>{$ago(sim.usageAt)}</dd></div>{/if}
  </dl>
</div>

<style>
  .number { font-family: var(--font-display); font-weight: 900; font-size: 2.3rem; line-height: 1.05; letter-spacing: -0.03em; color: var(--ink); }
  .big .number { font-size: clamp(3rem, 8vw, 4.5rem); }
  .meter { margin-top: 0.9rem; height: 16px; border-radius: 4px; background: var(--pale); overflow: hidden; }
  .big .meter { background: #fff; }
  .meter span { display: block; height: 100%; background: var(--ink); transition: width 0.4s ease; }
  p { margin-top: 0.5rem; font-weight: 600; color: var(--ink); }
  dl { display: flex; flex-wrap: wrap; gap: 0.7rem 2rem; margin: 1rem 0 0; }
  dt { font-size: 0.94rem; }
  dd { margin: 0; font-weight: 700; color: var(--ink); }
  @media (prefers-reduced-motion: reduce) { .meter span { transition: none; } }
</style>
