<script lang="ts">
  import { lang } from '$lib/i18n';
  import Backdrop from './Backdrop.svelte';

  /** A picture with a white card over it, like the top of the home page. The card can be higher than the picture, which grows along. */
  export let picture: string;
  // Who is in the photo of the office sits on the left, so there the card is on the right in both languages.
  $: right = picture === '/photos/business-wide.webp';
  // Two people fill this photo, so on a wide screen it moves over and the card lies on nobody's face. Its edge goes on out of focus behind the card.
  $: aside = picture === '/scenes/homenet-wide.webp';
</script>

<section class="hero">
  <div class="art" class:sticker={/\.svg$/i.test(picture)} class:aside>
    {#if aside}<div class="edge" style:--photo="url({$lang === 'ar' ? picture.replace('.webp', '-rtl.webp') : picture})"></div>{/if}
    <Backdrop src={picture} />
  </div>
  <div class="tb-container"><div class="say" class:right><slot /></div></div>
</section>

<style>
  .art { overflow: hidden; background: #a9d7fb; }
  .art :global(img) { width: 100%; height: auto; aspect-ratio: 1104 / 856; object-fit: cover; }
  .sticker :global(img) { padding: 1.5rem 1.5rem 3rem; object-fit: contain; }
  .say { position: relative; margin: -1.75rem calc(var(--gutter) * -1) 0; padding: 1.35rem var(--gutter) 0; border-radius: 28px 28px 0 0; background: var(--paper); }
  .say :global(h1) { font-size: clamp(2rem, 10.4vw, 3.9rem); font-weight: 900; }
  :global([dir='rtl']) .say :global(h1) { font-size: clamp(1.8rem, 9.2vw, 3.6rem); line-height: 1.24; }
  .say :global(h1 + p) { margin-top: 0.7rem; color: var(--ink); font-size: 1.15rem; }
  .say :global(.btn-row) { flex-wrap: nowrap; gap: 0.5rem; margin-top: 1.15rem; }
  .say :global(.btn-row .btn) { flex: 1 1 auto; padding-inline: 0.6rem; }
  @media (min-width: 861px) {
    .hero { display: grid; margin-bottom: 2.5rem; }
    .hero > * { grid-area: 1 / 1; }
    .art { position: relative; min-height: max(27rem, min(45vw, 100svh - 11.5rem)); }
    .art :global(img) { position: absolute; inset: 0; height: 100%; aspect-ratio: auto; object-position: 50% 20%; }
    .sticker :global(img) { left: auto; width: 45%; }
    .aside :global(img) { inset-inline: auto 0; width: 70%; object-position: 0 20%; mask-image: linear-gradient(to right, transparent, #000 18%); }
    /* The outer fifth of the photo, turned around so it meets itself. */
    .edge { position: absolute; inset-block: -4rem; inset-inline: -4rem 66%; background: var(--photo) 0 / 500% 100%; transform: scaleX(-1); filter: blur(2.5rem); }
    :global([dir='rtl']) .aside :global(img) { object-position: 100% 20%; mask-image: linear-gradient(to left, transparent, #000 18%); }
    :global([dir='rtl']) .edge { background-position: 100%; }
    .tb-container { align-self: end; margin-bottom: -2.5rem; padding-top: 1.5rem; }
    .say { width: clamp(20rem, 40vw, 30.5rem); margin: 0; padding: clamp(1.1rem, 2.6vw, 2.1rem); border-radius: var(--r-l); box-shadow: 0 18px 44px -18px rgb(16 32 58 / 0.28), 0 0 0 1px rgb(16 32 58 / 0.05); }
    .right { margin-left: auto; }
    .say :global(h1) { font-size: clamp(2rem, 4.1vw, 3.15rem); }
    .say :global(.btn-row .btn) { padding-inline: 0.4rem; font-size: clamp(0.9rem, 1.45vw, 1rem); }
    :global([dir='rtl']) .say :global(h1) { font-size: clamp(1.8rem, 3.7vw, 2.9rem); }
  }
</style>
