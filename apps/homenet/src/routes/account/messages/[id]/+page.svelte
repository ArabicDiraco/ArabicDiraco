<script lang="ts">
  import { tick } from 'svelte';
  import { enhance } from '$app/forms';
  import { pollChat } from '$lib/chatPoll';
  import Report from '$lib/components/Report.svelte';
  import { formatMoment } from '$lib/dates';
  import { href, lang, t } from '$lib/i18n/stores';
  import { formatPrice } from '$lib/types';
  export let data;
  export let form;

  let list: HTMLElement;
  let text = '';
  let sending = false;

  pollChat(4000);

  $: other = data.conversation.other;
  $: lastId = data.messages[data.messages.length - 1]?.id;
  $: if (list && lastId) toEnd(list);

  async function toEnd(el: HTMLElement) {
    await tick();
    el.scrollTop = el.scrollHeight;
  }

  function onKey(e: KeyboardEvent) {
    // Enter sends with a keyboard; on a touch screen it starts a new line.
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    if (text.trim()) (e.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
  }
</script>

<div class="ch">
  <header>
    <a class="ch-back" href={$href('/account/messages')} aria-label={$t('Back to messages')}><span>‹</span></a>
    <img src={other.avatarUrl} alt="" />
    <div class="ch-who">
      <h1>{other.displayName}</h1>
      <Report about="chat" id={data.conversation.id} />
    </div>
    <form
      method="POST"
      action={data.blockedByMe ? '?/unblock' : '?/block'}
      use:enhance={({ cancel }) => {
        if (!data.blockedByMe && !confirm($t('Block this person? You can no longer message each other and their homes are hidden.'))) cancel();
      }}
    >
      <button class="ad-btn" class:ad-btn--danger={!data.blockedByMe}>{$t(data.blockedByMe ? 'Unblock' : 'Block')}</button>
    </form>
  </header>

  {#if data.property}
    <a class="ch-home" href={$href(`/properties/${data.property.slug}`)}>
      <img src={data.property.images[0] || '/homenet/art/villa-palm.svg'} alt="" />
      <span><strong>{data.property.title}</strong><small>{formatPrice(data.property, $lang)}</small></span>
    </a>
  {:else}
    <p class="ch-home">{data.conversation.propertyTitle} · {$t('no longer online')}</p>
  {/if}

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="ch-list" bind:this={list} role="log" aria-label={$t('Messages')} tabindex="0">
    {#each data.messages as m (m.id)}
      <div class="ch-msg" class:mine={m.mine}>
        <p><span dir="auto">{m.body}</span></p>
        <time datetime={m.createdAt}>{formatMoment(m.createdAt, $lang)}</time>
      </div>
    {/each}
  </div>

  {#if data.blockedByMe}
    <p class="ch-note">{$t('You blocked this person. Unblock to write again.')}</p>
  {:else}
    {#if form?.error}<p class="ad-alert ad-alert--error ch-error" role="alert">{form.error}</p>{/if}
    <form
      class="ch-send"
      method="POST"
      action="?/send"
      use:enhance={() => {
        sending = true;
        return async ({ result, update }) => {
          await update({ reset: false });
          if (result.type === 'success') text = '';
          sending = false;
        };
      }}
    >
      <textarea class="ad-textarea" name="body" rows="1" maxlength="2000" required dir={text ? 'auto' : undefined} bind:value={text} on:keydown={onKey} aria-label={$t('Your message')} placeholder={$t('Write a message…')}></textarea>
      <button class="ad-btn" disabled={sending || !text.trim()}>{$t('Send')}</button>
    </form>
  {/if}
</div>

<style>
  .ch {
    display: flex;
    flex-direction: column;
    height: min(680px, calc(100dvh - 130px));
    min-height: 420px;
    overflow: hidden;
  }

  header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0 0 0.8rem;
  }

  .ch-who {
    flex: 1;
    min-width: 0;
    display: grid;
    justify-items: start;
    gap: 0.1rem;
  }

  header .ch-who h1 {
    max-width: 100%;
    margin: 0;
    font-size: 1rem;
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ad-ink);
  }

  header img {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    object-fit: cover;
  }

  header .ad-btn {
    padding: 0.45rem 0.85rem;
    font-size: 0.82rem;
  }

  .ch-back {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    font-size: 1.5rem;
    line-height: 1;
  }

  .ch-back span {
    display: block;
  }

  .ch-back:hover {
    background: var(--ad-fill);
  }

  .ch-home {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 0;
    padding: 0 0 0.8rem;
    border-bottom: 1px solid var(--ad-line);
    font-size: 0.85rem;
  }

  .ch-home img {
    width: 54px;
    height: 40px;
    border-radius: 8px;
    object-fit: cover;
  }

  .ch-home strong,
  .ch-home small {
    display: block;
  }

  .ch-home strong {
    color: var(--hn-action);
  }

  .ch-list {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    padding: 1rem 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .ch-msg {
    align-self: flex-start;
    max-width: min(80%, 30rem);
  }

  .ch-msg p {
    margin: 0;
    padding: 0.65rem 0.95rem;
    border-radius: 16px;
    border-end-start-radius: 4px;
    background: var(--ad-fill);
    line-height: 1.5;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .ch-msg p span {
    display: block;
    text-align: start;
  }

  .ch-msg.mine {
    align-self: flex-end;
  }

  .ch-msg.mine p {
    border-end-start-radius: 16px;
    border-end-end-radius: 4px;
    background: var(--hn-action);
    color: #ffffff;
  }

  time {
    display: block;
    margin-top: 0.2rem;
    font-size: 0.7rem;
    color: var(--ad-muted);
  }

  .mine time {
    text-align: end;
  }

  .ch-send {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.6rem 0 0;
    border-top: 1px solid var(--ad-line);
  }

  .ch-send textarea,
  .ch-send textarea:focus {
    padding-inline: 0;
    border: 0;
    background: none;
    box-shadow: none;
  }

  .ch-send textarea {
    resize: none;
    max-height: 140px;
    field-sizing: content;
  }

  .ch-note {
    margin: 0;
    padding: 1rem;
    border-top: 1px solid var(--ad-line);
    text-align: center;
    color: var(--ad-muted);
  }

  .ch-error {
    margin: 0 0 0.5rem;
  }

  @media (max-width: 860px) {
    .ch {
      height: calc(100dvh - 160px);
      min-height: 340px;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .ch-msg {
      animation: ch-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
  }

  @keyframes ch-in {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.97);
    }
  }
</style>
