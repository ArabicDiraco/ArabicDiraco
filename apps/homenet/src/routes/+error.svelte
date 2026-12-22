<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { stripLang } from '$lib/i18n';
  import { href, t } from '$lib/i18n/stores';
  import type { StickerName } from '$lib/stickers';
  import Sticker from '$lib/components/Sticker.svelte';

  interface Text {
    sticker: StickerName;
    title: string;
    text: string;
  }

  const LOST: Text = {
    sticker: 'lost',
    title: 'Page not found',
    text: 'Our camel looked behind every dune, but this page is not here. It may have moved, or the home is already sold or rented.'
  };
  const SIGN_IN: Text = {
    sticker: 'signin',
    title: 'Sign in to continue',
    text: 'This part of HomeNet is only for members who are signed in.'
  };
  const LOCKED: Text = {
    sticker: 'locked',
    title: 'You cannot open this page',
    text: 'This page belongs to someone else, or your account has no access to it.'
  };
  const BROKEN: Text = {
    sticker: 'broken',
    title: 'Something broke on our side',
    text: 'It is not your fault. We are repairing it, so please try again in a moment.'
  };
  const OFFLINE: Text = {
    sticker: 'offline',
    title: 'You are offline',
    text: 'Check your internet connection and try again.'
  };
  const OTHER: Text = {
    sticker: 'broken',
    title: 'This did not work',
    text: 'Go back and try it again, or start from the home page.'
  };

  let offline = false;
  onMount(() => {
    const check = () => (offline = !navigator.onLine);
    check();
    addEventListener('online', check);
    addEventListener('offline', check);
    return () => {
      removeEventListener('online', check);
      removeEventListener('offline', check);
    };
  });

  $: status = $page.status;
  $: content = offline
    ? OFFLINE
    : status === 404 || status === 410
      ? LOST
      : status === 401
        ? SIGN_IN
        : status === 403
          ? LOCKED
          : status >= 500
            ? BROKEN
            : OTHER;
  /** Our own pages say what is missing ("Property not found"), already in the visitor's language. */
  $: message = $page.error?.message ?? '';
  $: title = content === LOST && message && !message.startsWith('Not ') ? message : $t(content.title);
  $: digits = String(status);
  /** 404, 500, 403…: the sticker takes the place of the zero. */
  $: zero = !offline && digits.length === 3 && digits[1] === '0';
  $: canRetry = offline || content === BROKEN;
  $: next = encodeURIComponent(stripLang($page.url.pathname) + $page.url.search);
</script>

<svelte:head>
  <title>{title} | HomeNet</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<section class="er">
  <div class="hn-container er-in">
    <div class="er-code" dir="ltr">
      {#if zero}<span aria-hidden="true">{digits[0]}</span>{/if}
      <div class="er-sticker"><Sticker name={content.sticker} size="100%" /></div>
      {#if zero}<span aria-hidden="true">{digits[2]}</span>{/if}
    </div>
    <h1>{title}</h1>
    <p>{$t(content.text)}</p>
    <div class="er-actions">
      {#if canRetry}
        <button type="button" class="ad-btn" on:click={() => location.reload()}>{$t('Try again')}</button>
      {:else if content === SIGN_IN}
        <a class="ad-btn" href="{$href('/login')}?next={next}">{$t('Sign in')}</a>
      {/if}
      <a class="ad-btn" class:ad-btn--outline={canRetry || content === SIGN_IN} href={$href('/')}>{$t('Search homes')}</a>
      {#if content === LOST}
        <a class="ad-btn ad-btn--outline" href={$href('/agents')}>{$t('Find a verified advisor')}</a>
      {/if}
    </div>
    {#if !offline}<small>{$t('Error code {n}', { n: status })}</small>{/if}
  </div>
  <svg class="er-dunes" viewBox="0 0 1440 170" preserveAspectRatio="none" aria-hidden="true">
    <path fill="#ffae38" d="M0 90C260 10 520 30 820 100C1040 40 1260 20 1440 70V170H0Z" />
    <path fill="#ff9d10" d="M0 130C300 60 560 80 800 140C1000 80 1240 70 1440 120V170H0Z" />
    <path fill="#f27f00" d="M0 170C240 120 420 120 620 170ZM880 170C1080 110 1300 120 1440 150V170Z" />
  </svg>
</section>

<style>
  .er {
    position: relative;
    overflow: hidden;
    min-height: 70vh;
    display: flex;
    align-items: center;
    padding: 2.5rem 0 11rem;
    background: linear-gradient(#ffffff, #e6f3fb);
  }

  .er-in {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .er-code {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    font-size: clamp(6rem, 22vw, 11rem);
    font-weight: 800;
    line-height: 1;
    color: #003268;
  }

  .er-sticker {
    width: 1.15em;
    height: 1.15em;
  }

  h1 {
    margin: 1.25rem 0 0;
    font-size: clamp(1.5rem, 4vw, 2.2rem);
    overflow-wrap: anywhere;
  }

  p {
    margin: 0.6rem 0 0;
    max-width: 34rem;
    color: var(--ad-muted);
    line-height: 1.6;
  }

  .er-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.6rem;
    margin-top: 1.5rem;
  }

  small {
    margin-top: 1.1rem;
    color: var(--ad-muted);
  }

  .er-dunes {
    position: absolute;
    inset: auto 0 0;
    width: 100%;
    height: 8.5rem;
  }

  @media (prefers-reduced-motion: no-preference) {
    .er-sticker {
      animation:
        er-stick 650ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards,
        er-rock 5s 700ms ease-in-out infinite;
    }
  }

  @keyframes er-stick {
    from {
      transform: scale(1.7) rotate(18deg);
      opacity: 0;
    }
  }

  @keyframes er-rock {
    0%,
    100% {
      transform: rotate(-3deg);
    }
    50% {
      transform: rotate(4deg);
    }
  }
</style>
