<script lang="ts" context="module">
  /** A file that came in while this sheet was open. */
  export interface CameIn { hash: string; name: string; from: string }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import type { CloudWirelessSession } from '$lib/server/cloudDropbox';
  import { lang, t } from '$lib/i18n';
  import { call, copyText } from './act';
  import Icon from './Icon.svelte';
  import Pic from './Pic.svelte';
  import Sheet from './Sheet.svelte';
  import { guess } from './what';

  /** Shows a code. A phone that scans it can send photos to this folder without signing in. */
  export let folder: { hash: string; name: string };
  export let came: CameIn[] = [];
  export let onclose: () => void;

  type Code = CloudWirelessSession & { dropUrl: string; qrSvg: string };
  let code: Code | null = null;
  let others: Code[] = [];
  let error = '';
  let copied = false;
  let now = Date.now();

  $: over = !!code && Date.parse(code.expiresAt) <= now;
  $: until = code ? new Intl.DateTimeFormat($lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(code.expiresAt)) : '';

  async function fresh() {
    error = '';
    const said = await call('POST', '/wireless', { folderHash: folder.hash, expiresMinutes: 30 });
    if (said.ok) code = { ...said.body.session, dropUrl: said.body.dropUrl, qrSvg: said.body.qrSvg };
    else error = said.error;
  }
  async function start() {
    // A code that still works for a while is used again, so there are never more open doors than needed.
    const said = await call('GET', '/wireless');
    const open: Code[] = said.ok ? said.body.sessions : [];
    code = open.find((s) => s.folderHash === folder.hash && Date.parse(s.expiresAt) > Date.now() + 10 * 60_000) ?? null;
    others = open.filter((s) => s.id !== code?.id);
    if (!code) await fresh();
  }
  async function stop(s: Code) {
    const said = await call('DELETE', `/wireless?id=${s.id}`);
    if (!said.ok) return void (error = said.error);
    if (s.id === code?.id) onclose();
    else others = others.filter((o) => o.id !== s.id);
  }
  async function copy() {
    copied = !!code && (await copyText(code.dropUrl));
    setTimeout(() => (copied = false), 2500);
  }

  onMount(() => {
    void start();
    const tick = setInterval(() => (now = Date.now()), 5000);
    return () => clearInterval(tick);
  });
</script>

<Sheet title={$t('From your phone')} {onclose}>
  {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
  {#if code}
    <div class="cl-card code" class:over>
      <!-- Our own server draws this. -->
      <div class="qr" role="img" aria-label={$t('Code to scan with your phone')}>{@html code.qrSvg}</div>
      {#if over}
        <p>{$t('This code has ended.')}</p>
        <button type="button" class="btn" on:click={fresh}>{$t('Make a new code')}</button>
      {:else}
        <p>{$t('Point your phone’s camera at it')}</p>
        <span class="cl-fine">{folder.name ? $t('What you pick lands in “{folder}”.', { folder: folder.name }) : $t('What you pick lands in your Files.')} {$t('Works until {time}.', { time: until })}</span>
      {/if}
    </div>
    {#if came.length}
      <h2 role="status">{$t('{n} files came in', { n: came.length })}</h2>
      <ul class="wall">
        {#each came.slice(0, 40) as f (f.hash)}
          {@const kind = guess(f.name)}
          <li title={f.from}><span class="it"><Pic item={{ hash: f.hash, ...kind, thumb: kind.fileType === 'image' || kind.fileType === 'video' }} fill /></span><small dir="auto">{f.name}</small></li>
        {/each}
      </ul>
    {/if}
    {#if !over}
      <div class="cl-card">
        <button type="button" class="cl-row cl-row--icon" on:click={copy}><Icon name={copied ? 'check' : 'link'} /><span class="grow">{copied ? $t('Copied') : $t('Copy the link instead')}</span></button>
        <button type="button" class="cl-row cl-row--icon cl-row--bad" on:click={() => code && stop(code)}><Icon name="close" /><span class="grow">{$t('Stop this code now')}</span></button>
      </div>
    {/if}
  {:else if !error}
    <p class="cl-fine" role="status">{$t('One moment…')}</p>
  {/if}
  {#if others.length}
    <h2>{$t('Other codes that still work')}</h2>
    <ul class="cl-card">
      {#each others as s (s.id)}
        <li class="cl-row"><span class="grow" dir="auto">{s.folderName || $t('Files')}<small>{$t('{n} files came in', { n: s.uploadsCount })}</small></span><button type="button" class="cl-plain" on:click={() => stop(s)}>{$t('Stop')}</button></li>
      {/each}
    </ul>
  {/if}
  <p class="cl-fine">{$t('Anyone with this code can send files here, but can’t see what’s in it.')}</p>
</Sheet>

<style>
  .code { display: grid; justify-items: center; gap: 0.35rem; padding: 1.1rem 1rem 1.25rem; text-align: center; }
  .code p { font-size: 1.12rem; font-weight: 700; }
  .code .btn { margin-top: 0.5rem; }
  .qr { width: min(15rem, 68vw); }
  .qr :global(svg) { display: block; width: 100%; height: auto; }
  .over .qr { opacity: 0.12; }
  h2 { padding-inline: 0.25rem; }
  .wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.2rem, 1fr)); gap: 0.6rem; }
  .it { display: grid; aspect-ratio: 1; border-radius: 16px; background: #fff; overflow: hidden; }
  .wall small { display: block; margin-top: 0.2rem; color: var(--muted); font-size: 0.8rem; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @media (prefers-reduced-motion: no-preference) {
    .it { animation: land 420ms cubic-bezier(0.2, 1.3, 0.4, 1); }
    @keyframes land { from { opacity: 0; transform: scale(0.4) rotate(-8deg); } }
  }
</style>
