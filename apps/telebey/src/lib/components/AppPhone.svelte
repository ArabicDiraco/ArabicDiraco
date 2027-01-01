<script lang="ts">
  export let src: string;
  export let alt = '';
  /** How wide the phone is drawn, so the browser can take the small picture. */
  export let sizes = '290px';
  /** Off for a phone at the top of a page, which should be there right away. */
  export let lazy = true;

  // Our own pictures come in two sizes. One that Admin uploaded has only its own.
  $: small = /^\/app\/[a-z]+\.webp$/.test(src) ? src.replace('.webp', '-s.webp') : '';
</script>

<div class="phone"><img loading={lazy ? 'lazy' : 'eager'} srcset={small ? `${small} 468w, ${src} 780w` : undefined} sizes={small ? sizes : undefined} {src} {alt} width="390" height="844" /></div>

<style>
  .phone { width: min(100%, 290px); padding: 8px; border-radius: 44px; background: var(--ink); }
  img { display: block; width: 100%; height: auto; aspect-ratio: 390 / 844; object-fit: cover; object-position: top; border-radius: 36px; background: #fff; }
</style>
