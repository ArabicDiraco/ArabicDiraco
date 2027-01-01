<script lang="ts">
  import { l, t } from '$lib/i18n';
  import { onMount } from 'svelte';
  import { STICKERS, type Sticker } from '$lib/data/stickers';

  let canShare = false;
  let notice = '';

  onMount(() => {
    const probe = new File([''], 'sticker.png', { type: 'image/png' });
    canShare = Boolean(navigator.canShare?.({ files: [probe] }));
  });

  async function send(s: Sticker) {
    notice = '';
    try {
      const blob = await (await fetch(`/stickers/png/${s.id}.png`)).blob();
      await navigator.share({ files: [new File([blob], `telebey-${s.id}.png`, { type: 'image/png' })] });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') notice = $t('Couldn’t send “{name}”. Save it instead, then add it from your photos.', { name: $t(s.name) });
    }
  }
</script>

<svelte:head>
  <title>{$t('Sticker pack | Telebey')}</title>
  <meta name="description" content={$t('{n} free Telebey stickers starring Bey the SIM card. Download the pack for WhatsApp, Telegram and other chats.', { n: STICKERS.length })} />
</svelte:head>

<section class="page-head page-head--yellow">
  <div class="tb-container head-split">
    <div>
      <h1>{$t('The Bey sticker pack')}</h1>
      <p>{$t('Bey is a SIM card with feelings. {n} free stickers for your chats, with clear backgrounds.', { n: STICKERS.length })}</p>
      <div class="btn-row">
        <a class="btn btn--ink" href="/stickers/telebey-stickers.zip" download>{$t('Download all {n}', { n: STICKERS.length })}</a>
        <a class="btn btn--white" href={$l('/community')}>{$t('Use them in Community')}</a>
      </div>
    </div>
    <img src="/stickers/hello.svg" alt={$t('Bey, a blue SIM card, waving hello')} width="270" height="270" />
  </div>
</section>

<section class="sheet section">
  <div class="tb-container">
    <h2 class="sr-only">{$t('All stickers')}</h2>
    {#if notice}<p class="alert alert--err" role="alert">{notice}</p>{/if}
    <ul>
      {#each STICKERS as s (s.id)}
        <li>
          <img src="/stickers/{s.id}.svg" alt={$t(s.alt)} width="240" height="240" loading="lazy" />
          <h3>{$t(s.name)}</h3>
          <div class="btn-row">
            {#if canShare}<button type="button" class="btn btn--small" aria-label={$t('Send {name}', { name: $t(s.name) })} on:click={() => send(s)}>{$t('Send')}</button>{/if}
            <a class="btn btn--white btn--small" href="/stickers/png/{s.id}.png" download="telebey-{s.id}.png" aria-label={$t('Save {name}', { name: $t(s.name) })}>{$t('Save')}</a>
          </div>
        </li>
      {/each}
    </ul>
  </div>
</section>

<section class="section">
  <div class="tb-container how">
    <div>
      <h2>{$t('On WhatsApp')}</h2>
      <p>{$t('Save a sticker to your photos. In a chat, open the sticker tray, choose Create, and pick the picture.')}</p>
    </div>
    <div>
      <h2>{$t('On Telegram')}</h2>
      <p>{$t('Download the pack and unzip it. Message the official @Stickers bot, send /newpack, then send the PNG files one by one.')}</p>
    </div>
  </div>
</section>

<style>
  .sheet { background: #8fcbfa; }
  ul { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(4, 1fr); gap: 2.5rem 1.25rem; }
  li { display: grid; justify-items: center; align-content: end; gap: 0.6rem; text-align: center; }
  li img { width: min(100%, 230px); height: auto; transition: transform 180ms ease; }
  li:hover img { transform: rotate(-4deg) scale(1.04); }
  .alert { margin-bottom: 1.5rem; }
  li .btn-row { justify-content: center; gap: 0.5rem; }
  .how { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem clamp(2rem, 6vw, 5rem); }
  .how p { margin-top: 0.75rem; font-size: 1.1rem; }
  @media (max-width: 900px) { ul { grid-template-columns: repeat(3, 1fr); } }
  @media (max-width: 640px) { ul, .how { grid-template-columns: 1fr 1fr; } .how { grid-template-columns: 1fr; } }
</style>
