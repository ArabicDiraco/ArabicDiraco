<script lang="ts">
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Status from '$lib/components/Status.svelte';
  import { date } from '$lib/format';
  import { statusLabel, translator } from '$lib/i18n';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const k = $derived(data.kase);
  const evidence = $derived.by(() => {
    if (!k.evidence) return '';
    try {
      return JSON.stringify(JSON.parse(k.evidence), null, 2);
    } catch {
      return k.evidence;
    }
  });
</script>

<a class="muted" href="/ops/cases">← {t('nav.cases')}</a>
<FormMessage {form} done={t('common.done')} />

<section class="ad-card edge">
  <div class="spread">
    <div>
      <p class="ad-kicker">{k.type.toUpperCase().replace('_', ' ')} · <span class="mono">{k.reference}</span></p>
      <h2>{k.reason}</h2>
    </div>
    <div class="row"><Status value={k.severity} /><Status value={k.status} /></div>
  </div>
  <dl class="facts">
    <dt>{t('col.customer')}</dt><dd><a href={`/ops/customers/${k.customerReference}`}>{k.customerName}</a> <span class="mono muted">{k.customerReference}</span></dd>
    {#if k.transferReference}<dt>{t('nav.transfers')}</dt><dd><a class="mono" href={`/ops/transfers?focus=${k.transferId}`}>{k.transferReference}</a></dd>{/if}
    {#if k.provider}<dt>Provider</dt><dd class="mono">{k.provider} · {k.providerReference}</dd>{/if}
    <dt>{t('col.created')}</dt><dd>{date(k.createdAtUtc, data.lang)}</dd>
    {#if k.outcome}<dt>{t('ops.outcome')}</dt><dd><Status value={k.outcome} /> {k.decisionNote ?? ''} <small class="muted">{date(k.decidedAtUtc, data.lang)}</small></dd>{/if}
  </dl>
  {#if evidence}
    <h3>{t('ops.evidence')}</h3>
    <pre class="ad-band mono">{evidence}</pre>
  {/if}
</section>

{#if k.status !== 'closed'}
  <div class="grid">
    <section class="ad-card">
      <h3>{t('ops.decide')}</h3>
      <form method="POST" action="?/decide" class="stack">
        <label class="ad-field">
          <span>{t('ops.outcome')}</span>
          <select class="ad-input" name="outcome" required>
            {#each k.allowedOutcomes as o}<option value={o}>{statusLabel(o, data.lang)}</option>{/each}
          </select>
        </label>
        <label class="ad-field"><span>{t('common.reason')}</span><textarea class="ad-input" name="note" required minlength="5" maxlength="2000" rows="3"></textarea></label>
        <div><button class="ad-btn">{t('ops.decide')}</button></div>
      </form>
    </section>
    <section class="ad-card">
      <form method="POST" action="?/update" class="stack">
        <label class="ad-field"><span>{t('transfers.note')}</span><input class="ad-input" name="note" maxlength="2000" /></label>
        <div class="row">
          <button class="ad-btn ad-btn--outline" name="assign" value="1">{t('ops.assign')}</button>
          <button class="ad-btn ad-btn--outline" name="status" value="escalated">{t('ops.escalate')}</button>
        </div>
      </form>
    </section>
  </div>
{/if}

<style>
  pre {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 0.8125rem;
  }
</style>
