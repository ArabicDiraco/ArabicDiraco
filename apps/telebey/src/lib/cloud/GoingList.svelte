<script lang="ts">
  import { t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import Pic from './Pic.svelte';
  import type { Going, Sender } from './send';
  import { size } from './size';
  import { guess } from './what';

  /** The files that are on their way, each with its own bar. */
  export let sender: Sender;
  const { list } = sender;
  const SHOWN = 60;

  const ORDER: Record<Going['state'], number> = { sending: 0, stuck: 0, failed: 1, waiting: 2, done: 3, stopped: 4 };
  // What moves is at the top, and so is what went wrong.
  $: sorted = [...$list].sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.state === 'done' ? b.id - a.id : a.id - b.id));
</script>

<ul class="cl-card">
  {#each sorted.slice(0, SHOWN) as g (g.id)}
    <li class="cl-row">
      {#if g.picture}<img src={g.picture} alt="" />{:else}<Pic item={{ hash: '', ...guess(g.name) }} />{/if}
      <div class="grow">
        <span class="name" dir="auto">{g.name}</span>
        {#if g.state === 'sending' || g.state === 'stuck'}
          <div class="cl-bar" role="progressbar" aria-label={g.name} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round((g.sent / Math.max(1, g.size)) * 100)}><i style:width="{(g.sent / Math.max(1, g.size)) * 100}%"></i></div>
        {/if}
        <small class:bad={g.state === 'failed'}>
          {#if g.state === 'waiting'}{$t('Waiting')} · {size(g.size)}
          {:else if g.state === 'sending'}{$t('{sent} of {size}', { sent: size(g.sent), size: size(g.size) })}
          {:else if g.state === 'stuck'}{$t('No connection. It goes on by itself.')}
          {:else if g.state === 'done'}{size(g.size)}
          {:else if g.state === 'stopped'}{$t('Stopped')}
          {:else}{$t(g.error)}{/if}
        </small>
      </div>
      {#if g.state === 'done'}<span class="ok"><Icon name="check" size={22} /><span class="sr-only">{$t('Done')}</span></span>
      {:else if g.state === 'failed' || g.state === 'stopped'}<button type="button" class="cl-plain" on:click={() => sender.again(g.id)}>{$t('Try again')}</button>
      {:else}<button type="button" class="stop" aria-label={$t('Stop {name}', { name: g.name })} on:click={() => sender.stop(g.id)}><Icon name="close" size={20} /></button>{/if}
    </li>
  {/each}
</ul>
{#if sorted.length > SHOWN}<p class="cl-fine more">{$t('And {n} more', { n: sorted.length - SHOWN })}</p>{/if}

<style>
  .cl-row { --inset: 4.85rem; min-height: 4.2rem; }
  img { flex: none; width: 3rem; height: 3rem; border-radius: 12px; object-fit: cover; background: #e6eaf0; }
  .name { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cl-bar { margin: 0.35rem 0 0.2rem; }
  small.bad { color: var(--error); }
  .ok { color: var(--ok); }
  .stop { flex: none; display: grid; place-items: center; width: 2.5rem; height: 2.5rem; margin-inline-end: -0.5rem; padding: 0; border: 0; background: none; color: var(--muted); }
  .more { padding-inline: 1rem; }
</style>
