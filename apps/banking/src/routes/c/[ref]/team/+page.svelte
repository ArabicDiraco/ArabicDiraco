<script lang="ts">
  import FormMessage from '$lib/components/FormMessage.svelte';
  import Status from '$lib/components/Status.svelte';
  import { statusLabel, translator } from '$lib/i18n';

  let { data, form } = $props();
  const t = $derived(translator(data.lang));
  const roles = ['owner', 'admin', 'approver', 'initiator', 'viewer'];
  const canManage = $derived(['owner', 'admin'].includes(data.customer.myRole));
</script>

<FormMessage {form} done={t('common.done')} />

<section class="ad-card edge">
  <h2>{t('team.title')}</h2>
  <div class="mk-table-wrap">
    <table class="mk-table">
      <thead><tr><th>{t('col.name')}</th><th>{t('col.role')}</th><th>{t('col.status')}</th><th></th></tr></thead>
      <tbody>
        {#each data.members as m}
          <tr>
            <td>{m.name}<br /><small class="muted">{m.email}</small></td>
            <td>
              {#if canManage}
                <form method="POST" action="?/role" class="row">
                  <input type="hidden" name="id" value={m.id} />
                  <select class="ad-input" name="role" aria-label={t('col.role')}>
                    {#each roles as r}<option value={r} selected={m.role === r}>{statusLabel(r, data.lang)}</option>{/each}
                  </select>
                  <button class="ad-btn ad-btn--outline ad-btn--sm">{t('common.save')}</button>
                </form>
              {:else}{statusLabel(m.role, data.lang)}{/if}
            </td>
            <td><Status value={m.status} /></td>
            <td class="num">
              {#if canManage}
                <form method="POST" action="?/remove"><input type="hidden" name="id" value={m.id} /><button class="ad-btn ad-btn--danger ad-btn--sm">{t('team.remove')}</button></form>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

{#if canManage}
  <div class="grid">
    <section class="ad-card">
      <h3>{t('team.add')}</h3>
      <form method="POST" action="?/add" class="stack">
        <label class="ad-field"><span>{t('team.email')}</span><input class="ad-input" type="email" name="email" required /></label>
        <label class="ad-field">
          <span>{t('col.role')}</span>
          <select class="ad-input" name="role">{#each roles.slice(1) as r}<option value={r}>{statusLabel(r, data.lang)}</option>{/each}</select>
        </label>
        <div><button class="ad-btn">{t('team.add')}</button></div>
      </form>
    </section>
    <section class="ad-card">
      <h3>{t('team.threshold')}</h3>
      <form method="POST" action="?/threshold" class="stack">
        <label class="ad-field">
          <span>{t('pay.amount')}</span>
          <input class="ad-input num" name="threshold" inputmode="decimal" value={data.customer.dualApprovalThreshold ?? ''} />
          <small>{t('team.thresholdHelp')}</small>
        </label>
        <div><button class="ad-btn">{t('team.saveThreshold')}</button></div>
      </form>
    </section>
  </div>
{/if}
