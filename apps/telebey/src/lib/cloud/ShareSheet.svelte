<script lang="ts">
  import type { CloudShareEntry } from '$lib/server/cloudFiles';
  import { page } from '$app/stores';
  import { date, l, t } from '$lib/i18n';
  import { act, type Said } from './act';
  import Icon from './Icon.svelte';
  import LinkBox from './LinkBox.svelte';
  import Sheet from './Sheet.svelte';
  import { typeOf, type Item } from './what';

  /** The page gives this a fresh copy after every change. */
  export let item: Item;
  export let doors = { links: true, mail: true };
  export let onchange: () => Promise<void>;
  export let onclose: () => void;

  let error = '';
  let good = '';
  let busy = false;
  /** Which line is open to change. */
  let open: '' | 'password' | 'until' | 'max' | 'mail' = '';
  let password = '';
  let until = '';
  let max = '';
  let person = '';
  let permission: 'view' | 'edit' = 'view';
  let emails = '';
  let note = '';

  $: link = item.link ?? null;
  $: people = item.shares ?? [];
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);

  async function go(action: string, more: Record<string, unknown> = {}): Promise<Said> {
    busy = true;
    error = good = '';
    const said = await act(action, { itemType: typeOf(item), hash: item.hash, ...more });
    if (said.ok) await onchange();
    busy = false;
    error = said.error;
    return said;
  }

  function show(line: typeof open) {
    error = good = '';
    open = open === line ? '' : line;
    password = '';
    // The day itself counts too, so it ends at midnight where the customer is.
    until = link?.expiresAt ? local(link.expiresAt) : '';
    max = link?.maxDownloads ? String(link.maxDownloads) : '';
  }
  const local = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
  async function close(job: Promise<Said>) { if ((await job).ok) open = ''; }

  async function add() {
    if ((await go('share-user', { email: person, permission })).ok) person = '';
  }
  async function change(p: CloudShareEntry, next: string) {
    await (next === 'off' ? go('unshare-user', { email: p.sharedWithEmail }) : go('change-permission', { email: p.sharedWithEmail, permission: next }));
  }
  async function mail() {
    const said = await go('email-share', { emails, message: note });
    if (!said.ok) return;
    good = $t('Sent.');
    emails = note = '';
    open = '';
  }
</script>

<Sheet title={$t('Share')} {onclose}>
  <p class="name" dir="auto">{item.name}</p>
  {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
  {#if good}<p class="alert alert--ok" role="status">{good}</p>{/if}

  {#if doors.links || link}
    <div class="cl-card">
      <label class="cl-row cl-row--icon">
        <Icon name="link" />
        <span class="grow">{$t('Anyone with the link')}<small>{link ? $t('They can look and save it, without signing in.') : $t('The link is off.')}</small></span>
        <input type="checkbox" role="switch" class="cl-switch" checked={!!link} disabled={busy} on:change={(e) => go('share-link', { enabled: e.currentTarget.checked })} />
      </label>
      {#if link}
        <LinkBox url={link.url} name={item.name} />
        <button type="button" class="cl-row line" aria-expanded={open === 'password'} on:click={() => show('password')}><span class="grow">{$t('Password')}</span><span class="side">{link.hasPassword ? $t('On') : $t('Off')}</span></button>
        {#if open === 'password'}
          <form on:submit|preventDefault={() => close(go('share-password', { password }))}>
            <input class="input" bind:value={password} minlength="6" maxlength="100" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder={$t('At least 6 characters')} aria-label={$t('Password')} />
            <button class="btn btn--small" disabled={busy || password.trim().length < 6}>{$t('Save')}</button>
            {#if link.hasPassword}<button type="button" class="cl-plain" disabled={busy} on:click={() => close(go('share-password', { password: '' }))}>{$t('Take the password off')}</button>{/if}
          </form>
        {/if}
        <button type="button" class="cl-row line" aria-expanded={open === 'until'} on:click={() => show('until')}><span class="grow">{$t('Last day')}</span><span class="side">{link.expiresAt ? $date(link.expiresAt) : $t('No end')}</span></button>
        {#if open === 'until'}
          <form on:submit|preventDefault={() => close(go('share-rules', { expiresAt: until ? new Date(`${until}T23:59:59`).toISOString() : null }))}>
            <input class="input" type="date" bind:value={until} min={tomorrow} aria-label={$t('Last day')} />
            <button class="btn btn--small" disabled={busy}>{$t('Save')}</button>
          </form>
        {/if}
        <button type="button" class="cl-row line" aria-expanded={open === 'max'} on:click={() => show('max')}><span class="grow">{$t('Downloads')}</span><span class="side">{link.maxDownloads ? $t('{used} of {n} used', { used: link.used, n: link.maxDownloads }) : $t('No limit')}</span></button>
        {#if open === 'max'}
          <form on:submit|preventDefault={() => close(go('share-rules', { maxDownloads: Number(max) || null }))}>
            <input class="input" type="number" inputmode="numeric" min="1" max="100000" bind:value={max} placeholder={$t('No limit')} aria-label={$t('How many downloads')} />
            <button class="btn btn--small" disabled={busy}>{$t('Save')}</button>
            <p class="cl-fine">{$t('With a limit, people can only save it. They can’t look at it first.')}</p>
          </form>
        {/if}
        {#if doors.mail}
          <button type="button" class="cl-row line" aria-expanded={open === 'mail'} on:click={() => show('mail')}><span class="grow">{$t('Email the link')}</span></button>
          {#if open === 'mail'}
            <form class="tall" on:submit|preventDefault={mail}>
              <input class="input" type="text" inputmode="email" bind:value={emails} autocomplete="email" autocapitalize="off" placeholder={$t('Email address')} aria-label={$t('Email address')} required />
              <input class="input" bind:value={note} dir="auto" maxlength="200" placeholder={$t('A few words, if you like')} aria-label={$t('A few words, if you like')} />
              <button class="btn btn--small" disabled={busy || !emails.trim()}>{$t('Send')}</button>
            </form>
          {/if}
        {/if}
      {/if}
    </div>
  {/if}

  <h2>{$t('With people you know')}</h2>
  <div class="cl-card">
    {#if $page.data.user?.confirm}
      <div class="first"><p>{$t('Confirm your email address first. Then people know that it’s really from you.')}</p><a class="btn btn--small" href={$l('/profile#email')}>{$t('Confirm my address')}</a></div>
    {:else}<form on:submit|preventDefault={add}>
      <input class="input" type="email" bind:value={person} autocomplete="off" autocapitalize="off" placeholder={$t('Email address')} aria-label={$t('Email address')} required />
      <button class="btn btn--small" disabled={busy || !person.trim()}>{$t('Share')}</button>
      <label class="may">{$t('They can')}
        <select class="cl-pick" bind:value={permission}><option value="view">{$t('look at it')}</option><option value="edit">{$t('change it')}</option></select>
      </label>
    </form>{/if}
    {#each people as p (p.id)}
      <div class="cl-row cl-row--icon">
        <Icon name="person" />
        <span class="grow" dir="auto">{p.sharedWithEmail}</span>
        <select class="cl-pick" value={p.permission} disabled={busy} aria-label={$t('What {name} can do', { name: p.sharedWithEmail })} on:change={(e) => change(p, e.currentTarget.value)}>
          <option value="view">{$t('Can look')}</option>
          <option value="edit">{$t('Can change')}</option>
          <option value="off">{$t('Take away')}</option>
        </select>
      </div>
    {/each}
  </div>
  <p class="cl-fine">{$t('They sign in with that email address and find it under Shared.')}</p>
</Sheet>

<style>
  .name { padding-inline: 0.25rem; font-weight: 600; overflow-wrap: anywhere; }
  h2 { padding-inline: 0.25rem; }
  .line::before { content: ''; position: absolute; top: 0; inset-inline: var(--inset) 0; height: 1px; background: var(--hair); }
  form { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.6rem; padding: 0.75rem 1rem; }
  .first { display: grid; justify-items: start; gap: 0.75rem; padding: 0.9rem 1rem; }
  form.tall { grid-template-columns: minmax(0, 1fr); }
  form > .cl-plain, form > .cl-fine, form > .may { grid-column: 1 / -1; justify-self: start; }
  .may { color: var(--muted); }
  .may select { color: var(--deep); font-weight: 600; }
  .cl-row .cl-pick { max-width: 45%; }
  .cl-card > :is(form, .first) + .cl-row::before { content: ''; position: absolute; top: 0; inset-inline: var(--inset) 0; height: 1px; background: var(--hair); }
</style>
