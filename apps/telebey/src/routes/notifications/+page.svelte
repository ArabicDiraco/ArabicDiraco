<script lang="ts">
  import { date, l, t } from '$lib/i18n';
  import AccountShell from '$lib/components/AccountShell.svelte';
  import { ago } from '$lib/usage';
  import type { PageData } from './$types';

  export let data: PageData;
  type Notice = PageData['notices'][number];

  $: say = (n: Notice, text: string) => (n.kind === 'message' ? text : $t(text, { ...n.values, ...(n.values.date ? { date: $date(n.values.date) } : {}) }));
  const page = (n: Notice) => (n.kind === 'paid' ? '/order-history' : n.kind === 'refund' ? '/billing' : n.simId ? '/manage-data' : '');
</script>

<svelte:head><title>{$t('Notifications | Telebey')}</title><meta name="robots" content="noindex" /></svelte:head>

{#if data.user}
  <AccountShell user={data.user} unread={0}>
    <div class="panel">
      <div class="panel-head"><h2>{$t('Notifications')}</h2></div>
      {#if data.notices.length === 0}
        <p class="muted">{$t('Nothing yet. We tell you here when data runs low, a plan ends or an order is paid.')}</p>
      {:else}
        <div class="rows">
          {#each data.notices as n (n.id)}
            <article>
              <div class="row">
                <strong>{say(n, n.title)} {#if !n.read}<span class="status status--ok">{$t('New')}</span>{/if}</strong>
                <span class="fine">{$ago(n.createdAt)}</span>
              </div>
              <p>{say(n, n.text)}</p>
              {#if page(n)}<a class="link" href={$l(page(n))}>{$t('Open')}</a>{/if}
            </article>
          {/each}
        </div>
      {/if}
    </div>
  </AccountShell>
{:else}
  <div class="tb-container message">
    <img src="/stickers/hello.svg" alt="" />
    <h1>{$t('Notifications')}</h1>
    <p>{$t('Sign in to see your notifications.')}</p>
    <a href={$l('/login?next=/notifications')} class="btn">{$t('Sign in')}</a>
  </div>
{/if}

<style>
  article p { margin: 0.3rem 0; white-space: pre-line; overflow-wrap: anywhere; }
</style>
