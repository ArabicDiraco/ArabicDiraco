<script lang="ts">
  import type { Device } from '$lib/server/sessions';
  import { comma, lang, t } from '$lib/i18n';
  import { regionName } from '$lib/region';
  import { ago } from '$lib/usage';

  export let items: Device[];

  let busy = '';
  let error = '';
  let good = '';

  $: others = items.filter((d) => !d.here);
  $: name = (d: Device) => (d.app && d.system ? $t('{app} on {system}', { app: $t(d.app), system: d.system }) : $t(d.app) || d.system || $t('A device we don’t know'));

  async function end(id: string) {
    busy = id || 'others';
    error = good = '';
    try {
      const res = await fetch(`/api/telebey/devices?${id ? `id=${id}` : 'others=1'}`, { method: 'DELETE' });
      if (res.ok) {
        items = items.filter((d) => d.here || (id && d.id !== id));
        good = id ? 'Signed out.' : 'Signed out everywhere else.';
      } else error = (await res.json().catch(() => null))?.error ?? 'That didn’t work. Try again.';
    } catch {
      error = 'You seem to be offline. Check your connection and try again.';
    }
    busy = '';
  }
</script>

<div class="panel" id="devices">
  <h2>{$t('Where you’re signed in')}</h2>
  <p class="muted">{$t('Don’t know one of these? Sign it out.')}</p>
  {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
  {#if good}<p class="alert alert--ok" role="status">{$t(good)}</p>{/if}
  <ul class="rows">
    {#each items as d (d.id)}
      <li>
        <div>
          <strong><bdi>{name(d)}</bdi></strong>
          <p class="fine">{[d.here ? $t('This one') : $ago(d.seenAt), d.country && regionName(d.country, $lang)].filter(Boolean).join($comma)}</p>
        </div>
        {#if !d.here}<button type="button" class="btn btn--soft btn--small" disabled={!!busy} aria-label={$t('Sign out {name}', { name: name(d) })} on:click={() => end(d.id)}>{$t('Sign out')}</button>{/if}
      </li>
    {/each}
  </ul>
  {#if others.length > 1}
    <button type="button" class="btn btn--ink btn--small" disabled={!!busy} on:click={() => end('')}>{$t('Sign out everywhere else')}</button>
    <p class="fine">{$t('Phones that are sending files to your Cloud stop too, and so does your key for programs.')}</p>
  {/if}
</div>

<style>
  .muted { margin: 0.6rem 0 1.1rem; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: flex; justify-content: space-between; align-items: center; gap: 1rem; }
  li > div { min-width: 0; }
  .btn--soft { flex: none; }
  .btn--ink { margin-top: 1.25rem; }
  .btn--ink + .fine { margin-top: 0.6rem; }
</style>
