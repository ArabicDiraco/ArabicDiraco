<script lang="ts">
  import './cloud.css';

  /** The page for somebody who got a link: one narrow column in the middle. */
  export let title = '';
  export let sticker = '';
</script>

<div class="cl guest">
  <div class="tb-container col">
    {#if sticker}<img src="/stickers/{sticker}.svg" alt="" width="150" height="150" />{/if}
    {#if title}<h1 dir="auto">{title}</h1>{/if}
    <slot />
  </div>
</div>

<style>
  .guest { min-height: 70vh; padding-block: 2rem 4rem; }
  .col { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.1rem; max-width: 34rem; }
  h1 { font-size: clamp(1.7rem, 6vw, 2.15rem); text-align: center; overflow-wrap: anywhere; }
  img { justify-self: center; width: 150px; height: auto; }
  @media (max-width: 768px) { .guest { padding-top: 1.5rem; } }
</style>
