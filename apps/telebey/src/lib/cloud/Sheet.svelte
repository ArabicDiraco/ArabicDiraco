<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import './cloud.css';

  /** Comes up from the bottom of a phone, and is a card in the middle on a computer. */
  export let title: string;
  export let onclose: () => void;

  let dialog: HTMLDialogElement;
  let gone = false;
  let from: number | null = null;
  let pulled = 0;

  onMount(() => {
    dialog.showModal();
    return () => { gone = true; dialog.close(); };
  });

  // Like on a phone: pull it down and it goes away.
  function let_go() {
    if (pulled > 90) dialog.close();
    from = null;
    pulled = 0;
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={dialog} class="cl" class:held={from !== null} aria-label={title} style:translate={pulled ? `0 ${pulled}px` : undefined}
  on:close={() => !gone && onclose()} on:click={(e) => e.target === dialog && dialog.close()}
>
  <div class="in">
    <header
      on:touchstart|passive={(e) => (from = e.touches[0].clientY)} on:touchmove|passive={(e) => from !== null && (pulled = Math.max(0, e.touches[0].clientY - from))}
      on:touchend={let_go} on:touchcancel={let_go}
    >
      <strong>{title}</strong>
      <button type="button" class="cl-round" aria-label={$t('Close')} on:click={() => dialog.close()}><Icon name="close" size={20} /></button>
    </header>
    <div class="body"><slot /></div>
  </div>
</dialog>

<style>
  dialog { width: min(30rem, calc(100vw - 2rem)); max-width: none; max-height: min(46rem, calc(100dvh - 2rem)); margin: auto; padding: 0; border: 0; border-radius: 28px; overflow: hidden; box-shadow: 0 24px 70px rgb(16 32 58 / 0.32); }
  dialog::backdrop { background: rgb(16 32 58 / 0.4); }
  .in { display: flex; flex-direction: column; max-height: inherit; }
  header { flex: none; display: grid; grid-template-columns: 2.75rem minmax(0, 1fr) 2.75rem; align-items: center; gap: 0.5rem; padding: 0.85rem 1rem; }
  header strong { grid-column: 2; font-size: 1.1rem; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .body { display: grid; gap: 1rem; min-height: 0; padding: 0.15rem 1rem max(1.25rem, env(safe-area-inset-bottom)); overflow-y: auto; overscroll-behavior: contain; }
  .body > :global(*) { min-width: 0; }
  @media (prefers-reduced-motion: no-preference) {
    dialog[open] { animation: pop 180ms ease-out; }
    dialog[open]::backdrop { animation: dim 180ms ease-out; }
  }
  @keyframes pop { from { opacity: 0; transform: scale(0.96); } }
  @keyframes dim { from { opacity: 0; } }

  @media (max-width: 640px) {
    dialog { width: 100%; max-height: calc(100dvh - 2.5rem); margin: auto 0 0; border-radius: 28px 28px 0 0; transition: translate 200ms; }
    .held { transition: none; }
    header { position: relative; touch-action: none; }
    header::before { content: ''; position: absolute; top: 6px; inset-inline: 0; width: 2.4rem; height: 5px; margin-inline: auto; border-radius: 9px; background: #c3cad5; }
    @media (prefers-reduced-motion: no-preference) { dialog[open] { animation: up 260ms cubic-bezier(0.2, 0.8, 0.2, 1); } }
    @keyframes up { from { transform: translateY(100%); } }
    :global(html:has(dialog[open])) { overflow: hidden; }
  }
</style>
