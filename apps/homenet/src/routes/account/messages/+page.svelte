<script lang="ts">
  import { enhance } from '$app/forms';
  import { pollChat } from '$lib/chatPoll';
  import { formatMoment } from '$lib/dates';
  import { href, lang, t } from '$lib/i18n/stores';
  export let data;

  pollChat(10_000);
</script>

<h1>{$t('Messages')}</h1>

{#if data.conversations.length === 0}
  <div class="ac-empty">
    <p>{$t('No messages yet. Open a home from a private seller or an agent and choose "Start chat".')}</p>
    <a class="ad-btn" href={$href('/')}>{$t('Explore listings')}</a>
  </div>
{:else}
  <ul>
    {#each data.conversations as c (c.id)}
      <li>
        <!-- Not preloaded: opening a conversation marks it as read. -->
        <a href={$href(`/account/messages/${c.id}`)} class:unread={c.unread > 0} data-sveltekit-preload-data="off">
          <img src={c.other.avatarUrl} alt="" />
          <span class="ms-text">
            <strong>{c.other.displayName}</strong>
            <small>{c.propertyTitle}</small>
            <span class="ms-last">{c.lastFromMe ? `${$t('You')}: ` : ''}{c.lastMessage}</span>
          </span>
          <span class="ms-side">
            <time datetime={c.lastMessageAt}>{formatMoment(c.lastMessageAt, $lang)}</time>
            {#if c.unread > 0}<b aria-label={$t('{n} new', { n: c.unread })}>{c.unread}</b>{/if}
          </span>
        </a>
      </li>
    {/each}
  </ul>
{/if}

{#if data.blocked.length > 0}
  <h2>{$t('Blocked people')}</h2>
  <ul>
    {#each data.blocked as b (b.id)}
      <li class="ms-blocked">
        <img src={b.avatarUrl} alt="" />
        <strong>{b.displayName}</strong>
        <form method="POST" action="?/unblock" use:enhance>
          <input type="hidden" name="id" value={b.id} />
          <button class="ad-btn ad-btn--outline">{$t('Unblock')}</button>
        </form>
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    border-bottom: 1px solid var(--ad-line);
  }

  li a,
  .ms-blocked {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0.9rem 0.75rem;
  }

  li a {
    border-radius: 12px;
    transition: background 140ms ease;
  }

  li a:hover {
    background: var(--ad-fill);
  }

  img {
    width: 46px;
    height: 46px;
    border-radius: 50%;
    object-fit: cover;
    flex: none;
  }

  .ms-text {
    flex: 1;
    min-width: 0;
  }

  .ms-text > * {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  strong {
    color: var(--ad-ink);
  }

  small,
  time {
    font-size: 0.78rem;
    color: var(--ad-muted);
  }

  .ms-last {
    margin-top: 0.2rem;
    font-size: 0.9rem;
  }

  .unread .ms-last {
    font-weight: 600;
    color: var(--ad-ink);
  }

  .ms-side {
    display: grid;
    justify-items: end;
    gap: 0.35rem;
    flex: none;
  }

  b {
    min-width: 20px;
    padding: 0 6px;
    border-radius: 999px;
    background: #c04e37;
    color: #ffffff;
    font-size: 0.72rem;
    line-height: 20px;
    text-align: center;
  }

  h2 {
    margin: 2.5rem 0 0.5rem;
    font-size: 1.15rem;
  }

  .ms-blocked strong {
    flex: 1;
  }
</style>
