<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { CloudComment } from '$lib/server/cloudDropbox';
  import { t } from '$lib/i18n';
  import { call } from './act';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';
  import { when } from './what';

  export let item: { hash: string; name: string };
  export let onclose: () => void;

  let comments: CloudComment[] | null = null;
  let body = '';
  let error = '';
  let busy = false;
  let end: HTMLElement;

  async function look() {
    const said = await call('GET', `/comments/${item.hash}`);
    if (!said.ok) return void (error = said.error);
    comments = said.body.comments;
    await tick();
    end?.scrollIntoView({ block: 'end' });
  }
  onMount(look);

  async function send() {
    busy = true;
    const said = await call('POST', `/comments/${item.hash}`, { body });
    busy = false;
    error = said.error;
    if (!said.ok) return;
    body = '';
    await look();
  }
  async function remove(c: CloudComment) {
    const said = await call('DELETE', `/comments/${item.hash}?id=${c.id}`);
    error = said.error;
    if (said.ok) await look();
  }
</script>

<Sheet title={$t('Comments')} {onclose}>
  {#if comments?.length}
    <ul>
      {#each comments as c (c.id)}
        <li class:mine={c.mine}>
          <p dir="auto">{c.body}</p>
          <small>
            {c.mine ? $t('You') : c.authorName} · {$when(c.createdAt)}
            {#if c.canDelete}<button type="button" class="cl-plain" on:click={() => remove(c)}>{$t('Delete')}</button>{/if}
          </small>
        </li>
      {/each}
    </ul>
  {:else if comments}
    <p class="cl-fine">{$t('Nothing here yet. You and the people you share it with can write something about this file.')}</p>
  {:else if !error}
    <p class="cl-fine" role="status">{$t('One moment…')}</p>
  {/if}
  {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
  <form bind:this={end} on:submit|preventDefault={send}>
    <input class="input" bind:value={body} dir="auto" maxlength="1000" autocomplete="off" enterkeyhint="send" placeholder={$t('Write something')} aria-label={$t('Your comment')} />
    <button class="cl-round" aria-label={$t('Send')} disabled={busy || !body.trim()}><Icon name="upload" size={20} /></button>
  </form>
</Sheet>

<style>
  ul { display: grid; gap: 0.75rem; }
  li { justify-self: start; max-width: 85%; }
  li p { padding: 0.55rem 0.9rem; border-radius: 18px; background: #fff; overflow-wrap: anywhere; white-space: pre-wrap; }
  li.mine { justify-self: end; }
  li.mine p { background: var(--deep); color: #fff; }
  small { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem; padding-inline: 0.6rem; color: var(--muted); font-size: 0.86rem; }
  small button { font-size: inherit; }
  form { display: flex; align-items: center; gap: 0.5rem; }
  form .cl-round { background: var(--deep); color: #fff; }
  form .cl-round:disabled { background: #c9d2de; }
</style>
