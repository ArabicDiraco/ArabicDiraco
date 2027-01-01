<script lang="ts">
  import { lang } from '$lib/i18n';

  /**
   * The picture behind the card at the top of a page. Ours have a wide version, one for phones, and one that is turned around for the
   * Arabic page, where the card is on the other side. They are made with scripts/build-photos.mjs and scripts/build-scenes.mjs.
   */
  export let src: string;

  $: ours = /^\/(?:photos|scenes)\/[a-z]+(?=-wide\.webp$)/.exec(src)?.[0] ?? '';
  // The office has letters on its screens, so that one never turns around.
  $: turned = $lang === 'ar' && ours !== '/photos/business';
</script>

{#if ours}
  <picture>
    <source media="(min-width: 861px)" srcset="{ours}-wide{turned ? '-rtl' : ''}.webp" width="1470" height="735" />
    <img src="{ours}-phone.webp" srcset={ours.startsWith('/photos/') ? `${ours}-phone-s.webp 780w, ${ours}-phone.webp 1104w` : undefined} sizes={ours.startsWith('/photos/') ? '100vw' : undefined} alt="" width="1104" height="856" fetchpriority="high" />
  </picture>
{:else}
  <img {src} alt="" fetchpriority="high" />
{/if}
