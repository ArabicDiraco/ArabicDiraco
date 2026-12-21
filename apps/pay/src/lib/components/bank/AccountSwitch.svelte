<script lang="ts">
  import { page } from '$app/stores';
  import type { BankMembership } from '$lib/bank';

  /**
   * Personal / Business switch: one pill per banking customer the payer belongs to. Choosing one is a small POST, so the
   * choice is kept on the server (a cookie) and every page and form uses that customer. Without a business yet, a link
   * to open one.
   */
  export let compact = false;
  /** On the personal tab row: on phones only the icons show (names stay for screen readers and as a tooltip). */
  export let dense = false;
  $: list = (($page.data.memberships ?? []) as BankMembership[]).filter((m) => m.status !== 'closed');
  $: current = $page.data.membership?.reference as string | undefined;
  $: hasBusiness = list.some((m) => m.type === 'business');
  const label = (m: BankMembership) => (m.type === 'personal' ? 'Personal' : m.displayName);
</script>

{#if list.length}
  <div class="sw" class:compact class:dense role="group" aria-label="Account">
    {#each list as m}
      <form method="POST" action="/dashboard/switch">
        <input type="hidden" name="customer" value={m.reference} />
        <button class:on={m.reference === current} aria-pressed={m.reference === current} title={m.type === 'business' ? `Business · ${m.displayName}` : 'Personal'}>
          <span class="dot" class:biz={m.type === 'business'} aria-hidden="true">{m.type === 'business' ? m.displayName.charAt(0).toUpperCase() : ''}</span>
          <span class="lbl">{label(m)}</span>
        </button>
      </form>
    {/each}
    {#if !hasBusiness}
      <a href="/dashboard/business" class="add" title="Open a business account">+ <span class="lbl">Business</span></a>
    {/if}
  </div>
{/if}

<style>
  .sw { display: flex; gap: 0.25rem; padding: 0.25rem; border-radius: 999px; background: var(--ad-fill); max-width: 100%; overflow-x: auto; scrollbar-width: none; }
  .sw::-webkit-scrollbar { display: none; }
  .sw form { display: contents; }
  .sw button, .add { display: inline-flex; align-items: center; gap: 0.5rem; flex: none; max-width: 14rem; padding: 0.4375rem 0.875rem 0.4375rem 0.5rem; border: 0; border-radius: 999px; background: none; font: inherit; font-size: 0.8125rem; font-weight: 600; color: var(--ad-muted); text-decoration: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
  .add { padding-left: 0.875rem; }
  .sw button:hover, .add:hover { color: var(--ad-ink); }
  .sw button.on { background: #ffffff; color: var(--ad-ink); outline: 1px solid var(--ad-border); outline-offset: -1px; }
  .dot { display: inline-grid; place-items: center; flex: none; width: 1.375rem; height: 1.375rem; border-radius: 50%; background: var(--ad-ink); color: #ffffff; font-size: 0.625rem; font-weight: 800; }
  .dot:not(.biz)::before { content: ''; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: #ffffff; }
  .dot.biz { border-radius: 0.375rem; }
  /* in the business sidebar: one row per account, so any number of businesses fits */
  .compact { display: grid; width: 100%; border-radius: 14px; }
  .compact button, .compact .add { max-width: none; width: 100%; justify-content: start; border-radius: 10px; }
  .lbl { overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 640px) {
    .dense button { padding: 0.3125rem; }
    .dense .add { padding: 0.3125rem 0.625rem; }
    .dense .lbl { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  }
</style>
