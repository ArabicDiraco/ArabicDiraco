<script lang="ts">
  import Status from '$lib/components/Status.svelte';
  import { statusLabel, translator } from '$lib/i18n';

  let { data } = $props();
  const t = $derived(translator(data.lang));
</script>

<section class="stack">
  <div class="spread">
    <div>
      <h1 class="ad-title">{t('home.title')}</h1>
      <p class="ad-lead">{t('home.lead')}</p>
    </div>
    <a class="ad-btn" href="/register">{t('home.open')}</a>
  </div>

  {#if data.memberships.length === 0}
    <p class="ad-band">{t('home.none')}</p>
  {:else}
    <div class="grid">
      {#each data.memberships as m}
        <a class="ad-card" href={`/c/${m.reference}`} data-testid="membership">
          <p class="ad-kicker">{statusLabel(m.type, data.lang)} · {statusLabel(m.role, data.lang)}</p>
          <h2>{m.displayName}</h2>
          <p class="mono muted">{m.reference}</p>
          <div class="row"><Status value={m.status} /><Status value={m.verificationStatus} /></div>
        </a>
      {/each}
    </div>
  {/if}
</section>
