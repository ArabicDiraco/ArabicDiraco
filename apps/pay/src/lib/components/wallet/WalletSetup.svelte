<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { MIN_PASSPHRASE, type WalletController } from '$lib/wallet/client';

  /** First run (or a new wallet): create one with a recovery phrase and a backup check, or import one. */
  export let ctl: WalletController;
  export let first = true;
  const dispatch = createEventDispatcher<{ done: void; cancel: void }>();

  let mode: 'create' | 'import' = 'create';
  let pass = '';
  let pass2 = '';
  let phrase = '';
  let busy = false;
  let error = '';
  let words: string[] = [];
  let quiz: number[] = [];
  let answers: string[] = [];
  let step: 'form' | 'backup' | 'quiz' = 'form';
  let saved = false;

  function checkPass(): boolean {
    if (pass.length < MIN_PASSPHRASE) return ((error = `Use a passphrase of at least ${MIN_PASSPHRASE} characters.`), false);
    if (pass !== pass2) return ((error = 'The two passphrases are not the same.'), false);
    return true;
  }

  async function create() {
    error = '';
    if (!checkPass()) return;
    busy = true;
    try {
      words = (await ctl.create(pass)).split(' ');
      pass = pass2 = '';
      step = 'backup';
    } catch (e) {
      error = e instanceof Error ? e.message : 'Could not create the wallet.';
    } finally {
      busy = false;
    }
  }

  function startQuiz() {
    const picks = new Set<number>();
    while (picks.size < 3) picks.add(Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 * words.length));
    quiz = [...picks].sort((a, b) => a - b);
    answers = quiz.map(() => '');
    step = 'quiz';
  }

  function finishQuiz() {
    if (quiz.every((q, i) => answers[i].trim().toLowerCase() === words[q])) {
      words = [];
      dispatch('done');
    } else error = 'One or more words do not match. Check your written copy.';
  }

  async function doImport() {
    error = '';
    const n = phrase.trim().split(/\s+/).length;
    if (n !== 12 && n !== 24) return (error = 'A recovery phrase has 12 or 24 words.');
    if (!checkPass()) return;
    busy = true;
    try {
      await ctl.import(phrase, pass);
      phrase = pass = pass2 = '';
      dispatch('done');
    } catch (e) {
      const name = e instanceof Error ? e.name : '';
      error = name === 'InvalidSeedPhraseError' ? 'That recovery phrase is not valid. Check the words and their order.' : e instanceof Error ? e.message : 'Could not import the wallet.';
    } finally {
      busy = false;
    }
  }
</script>

<section class="bk-panel wl-stack" style="max-width:40rem">
  {#if step === 'form'}
    <h2>{first ? 'Set up your crypto wallet' : 'Add a wallet'}</h2>
    <p class="wl-muted">This wallet is self-custodial: the keys are made and kept in this browser, encrypted with your passphrase. Diraco never sees them and cannot recover them for you.</p>
    <div class="bk-seg" role="tablist">
      <button type="button" class:on={mode === 'create'} on:click={() => ((mode = 'create'), (error = ''))}>Create new</button>
      <button type="button" class:on={mode === 'import'} on:click={() => ((mode = 'import'), (error = ''))}>Import existing</button>
    </div>
    <form class="wl-stack" on:submit|preventDefault={mode === 'create' ? create : doImport}>
      {#if mode === 'import'}
        <div class="field">
          <label for="phrase">Recovery phrase (12 or 24 words)</label>
          <textarea id="phrase" class="input wl-mono" rows="3" bind:value={phrase} autocomplete="off" autocapitalize="off" spellcheck="false" required></textarea>
        </div>
      {/if}
      <div class="field">
        <label for="pass">Wallet passphrase</label>
        <input id="pass" class="input" type="password" bind:value={pass} autocomplete="new-password" minlength={MIN_PASSPHRASE} required />
        <span class="hint">At least {MIN_PASSPHRASE} characters. You need it to unlock the wallet on this device.</span>
      </div>
      <div class="field">
        <label for="pass2">Repeat passphrase</label>
        <input id="pass2" class="input" type="password" bind:value={pass2} autocomplete="new-password" required />
      </div>
      {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
      <div class="wl-actions">
        <button class="btn" disabled={busy}>{busy ? 'Working…' : mode === 'create' ? 'Create wallet' : 'Import wallet'}</button>
        {#if !first}<button type="button" class="wl-link" on:click={() => dispatch('cancel')}>Cancel</button>{/if}
      </div>
    </form>
  {:else if step === 'backup'}
    <h2>Write down your recovery phrase</h2>
    <p class="wl-muted">These {words.length} words are the only way to restore this wallet if this browser is lost or reset. Write them on paper, in order, and keep them offline. Anyone with them can take your crypto, and Diraco will never ask you for them.</p>
    <ol class="wl-words">{#each words as w}<li>{w}</li>{/each}</ol>
    <label class="wl-actions"><input type="checkbox" bind:checked={saved} /> I wrote the words down, in order.</label>
    <div class="wl-actions"><button type="button" class="btn" disabled={!saved} on:click={startQuiz}>Continue</button></div>
  {:else}
    <h2>Check your backup</h2>
    <p class="wl-muted">Type these words from your written copy.</p>
    <form class="wl-stack" on:submit|preventDefault={finishQuiz}>
      {#each quiz as q, i}
        <div class="field">
          <label for="q{i}">Word {q + 1}</label>
          <input id="q{i}" class="input wl-mono" bind:value={answers[i]} autocomplete="off" autocapitalize="off" spellcheck="false" required />
        </div>
      {/each}
      {#if error}<p class="alert alert--error" role="alert">{error}</p>{/if}
      <div class="wl-actions">
        <button class="btn">Finish</button>
        <button type="button" class="wl-link" on:click={() => ((step = 'backup'), (error = ''))}>Show the words again</button>
      </div>
    </form>
  {/if}
</section>
