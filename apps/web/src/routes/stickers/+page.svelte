<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import Sticker from '$components/common/Sticker.svelte';
  import { stickerNames, stickers, stickerSrc, type StickerGroup, type StickerName } from '$lib/stickers';

  const groups: { id: StickerGroup; title: string }[] = [
    { id: 'made', title: 'Made with Diraco' },
    { id: 'messenger', title: 'The messenger' },
    { id: 'life', title: 'From home' },
    { id: 'diraco', title: 'On Diraco' }
  ];

  /** PNG at 512 x 512, the size WhatsApp and Telegram ask for. */
  const SIZE = 512;
  let busy: StickerName | null = null;
  let error = '';

  async function savePng(name: StickerName) {
    busy = name;
    error = '';
    try {
      const img = new Image();
      img.src = stickerSrc(name);
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      canvas.getContext('2d')!.drawImage(img, 0, 0, SIZE, SIZE);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
      if (!blob) throw new Error('no image');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `diraco-${name}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      error = `Could not save “${stickers[name].label}”. Please try again.`;
    } finally {
      busy = null;
    }
  }
</script>

<SeoHead
  title="Stickers — Arabic Diraco"
  description="The Diraco sticker pack: {stickerNames.length} stickers to send in chats or save as pictures."
/>

<div class="au-page">
  <header class="au-hero">
    <div>
      <h1 class="au-hero-big">Stickers</h1>
      <p class="lead">
        {stickerNames.length} stickers drawn for Diraco. Send them in <a href="/messages">your chats</a>, or tap one to save it as a picture.
      </p>
    </div>
  </header>

  {#if error}<p class="ad-alert ad-alert--error" role="alert">{error}</p>{/if}

  {#each groups as group}
    <section class="group" aria-labelledby="st-{group.id}">
      <h2 class="au-section-title" id="st-{group.id}">{group.title}</h2>
      <ul>
        {#each stickerNames.filter((n) => stickers[n].group === group.id) as name}
          <li>
            <button type="button" disabled={busy === name} aria-label="Save {stickers[name].label} as a picture" on:click={() => savePng(name)}>
              <Sticker {name} size="100%" />
              <span class="name">{stickers[name].label}</span>
              <span class="ar" lang="ar" dir="rtl">{stickers[name].ar}</span>
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>

<style>
  .lead {
    max-width: 34rem;
    margin-top: 0.75rem;
    font-size: 1.0625rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .lead a {
    color: var(--ad-palm);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .group + .group {
    margin-top: 2.5rem;
  }

  ul {
    list-style: none;
    margin: 0.75rem -0.75rem 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }

  button {
    display: block;
    width: 100%;
    padding: 0.75rem;
    border-radius: var(--radius-lg);
    text-align: center;
    color: var(--ad-ink);
  }

  button:hover {
    background: var(--ad-band);
  }

  .name,
  .ar {
    display: block;
    line-height: 1.35;
  }

  .name {
    margin-top: 0.5rem;
    font-family: var(--ad-heading-font);
    font-size: 0.9375rem;
    font-weight: 600;
  }

  .ar {
    font-size: 0.9375rem;
    color: var(--ad-muted);
  }

  @media (max-width: 760px) {
    ul {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 480px) {
    ul {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
