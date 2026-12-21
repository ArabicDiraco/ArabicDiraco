<script lang="ts">
  import { enhance } from '$app/forms';
  import type { ActionData } from './$types';
  import { COUNTRIES, MONEY } from '$lib/bank';
  import SandboxNote from '$lib/components/bank/SandboxNote.svelte';

  /** Open a business account: the payer becomes its owner. The business is checked (KYB) before money can move. */
  export let form: ActionData;
  $: v = (form?.values ?? { countryCode: 'AE', currency: 'AED' }) as Record<string, string>;
  $: fields = (form?.fields ?? {}) as Record<string, string>;
  let busy = false;
</script>

<svelte:head>
  <title>Open a business account — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="bk-page">
  <header class="bk-head">
    <div>
      <h1>Open a business account</h1>
      <p>Get paid by card and crypto with payment links and QR codes, pay suppliers, and give your team cards.</p>
    </div>
  </header>

  <section class="bk-grid2">
    <div class="bk-panel">
      <h2>Your business</h2>
      {#if form?.message}<p class="alert alert--error" role="alert">{form.message}</p>{/if}
      <form method="POST" use:enhance={() => { busy = true; return async ({ update }) => { busy = false; await update(); }; }}>
        <div class="field">
          <label for="legalName">Registered company name</label>
          <input id="legalName" name="legalName" class="input" class:is-invalid={fields.legalName} required minlength="2" maxlength="200" value={v.legalName ?? ''} autocomplete="organization" />
          {#if fields.legalName}<span class="error">{fields.legalName}</span>{:else}<span class="hint">As on the trade licence.</span>{/if}
        </div>
        <div class="field">
          <label for="displayName">Trading name <span class="opt">(optional)</span></label>
          <input id="displayName" name="displayName" class="input" maxlength="140" value={v.displayName ?? ''} />
          <span class="hint">What your customers see on payment links and receipts.</span>
        </div>
        <div class="bk-row2">
          <div class="field">
            <label for="registrationNumber">Licence or registration number</label>
            <input id="registrationNumber" name="registrationNumber" class="input" class:is-invalid={fields.registrationNumber} required maxlength="60" value={v.registrationNumber ?? ''} />
            {#if fields.registrationNumber}<span class="error">{fields.registrationNumber}</span>{/if}
          </div>
          <div class="field">
            <label for="countryCode">Registered in</label>
            <select id="countryCode" name="countryCode" class="input" value={v.countryCode ?? 'AE'}>
              {#each COUNTRIES as [code, name]}<option value={code}>{name}</option>{/each}
            </select>
          </div>
        </div>
        <div class="field">
          <span class="label" id="cur-label">Main currency</span>
          <div class="chips" role="radiogroup" aria-labelledby="cur-label">
            {#each MONEY as c}
              <label class="chip"><input type="radio" name="currency" value={c} checked={(v.currency ?? 'AED') === c} /><span>{c}</span></label>
            {/each}
          </div>
          <span class="hint">Payments from your links land here. You can add other currencies later.</span>
        </div>
        <div class="field">
          <label for="phone">Business phone <span class="opt">(optional)</span></label>
          <input id="phone" name="phone" class="input" maxlength="20" value={v.phone ?? ''} inputmode="tel" />
          {#if fields.phone}<span class="error">{fields.phone}</span>{/if}
        </div>
        <button class="btn btn--block" disabled={busy}>{busy ? 'Opening…' : 'Open business account'}</button>
      </form>
    </div>
    <div class="bk-panel bk-panel--band why">
      <h2>Diraco Pay for business</h2>
      <ul class="checks">
        <li>Payment links and QR codes: get paid by card or crypto</li>
        <li>Sales per day, and every payment with its fee</li>
        <li>Pay suppliers in AED, EUR, USD and GBP</li>
        <li>Cards and roles for your team, with a second approval for large payments</li>
        <li>Your personal account stays separate: switch with one tap</li>
      </ul>
      <SandboxNote>Business accounts are opened in the sandbox: your business is checked by our team, and all money is simulated.</SandboxNote>
    </div>
  </section>
</div>

<style>
  .opt { font-weight: 400; color: var(--ad-muted); }
  .why { display: grid; gap: 1rem; align-content: start; }
  .why h2 { margin: 0; }
  .why .checks { margin: 0; }
</style>
