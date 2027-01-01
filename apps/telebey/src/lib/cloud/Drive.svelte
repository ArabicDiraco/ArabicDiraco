<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { afterNavigate, goto, invalidate, pushState, replaceState } from '$app/navigation';
  import { navigating, page } from '$app/stores';
  import type { CloudFile } from '$lib/server/cloudFiles';
  import type { CloudFileRequest } from '$lib/server/cloudDropbox';
  import type { CloudLiveEvent } from '$lib/server/cloudEvents';
  import type { CloudNotification } from '$lib/server/cloudStore';
  import type { PageData } from '../../routes/cloud/$types';
  import { date, l, t, tx } from '$lib/i18n';
  import ActivityList from './ActivityList.svelte';
  import AddSheet from './AddSheet.svelte';
  import AskSheet from './AskSheet.svelte';
  import AskedSheet from './AskedSheet.svelte';
  import CatalogHub from './CatalogHub.svelte';
  import CloudBar from './CloudBar.svelte';
  import CommentsSheet from './CommentsSheet.svelte';
  import GoingCard from './GoingCard.svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import ItemRow from './ItemRow.svelte';
  import ItemSheet, { type Doing } from './ItemSheet.svelte';
  import HomeSheet from './HomeSheet.svelte';
  import KeysSheet from './KeysSheet.svelte';
  import MoveSheet from './MoveSheet.svelte';
  import NameSheet from './NameSheet.svelte';
  import PhoneSheet, { type CameIn } from './PhoneSheet.svelte';
  import PhotoWall from './PhotoWall.svelte';
  import ShareSheet from './ShareSheet.svelte';
  import SpaceCard from './SpaceCard.svelte';
  import SpaceSheet from './SpaceSheet.svelte';
  import SureSheet from './SureSheet.svelte';
  import VersionsSheet from './VersionsSheet.svelte';
  import Viewer from './Viewer.svelte';
  import { act, call } from './act';
  import { cloudApp, waitForInstaller } from './app';
  import { keepAwake } from './awake';
  import { saveSmallPicture, smallPicture } from './picture';
  import { dropped, isJunk, makeSender, picked, progress, type Placed } from './send';
  import { fileUrl, isFile, MOST_IN_ZIP, save, typeOf, when, zipUrl, type Item } from './what';
  import './cloud.css';

  /** Telebey Cloud for somebody who is signed in. Where you are is in the address, so the back button works. */
  export let cloud: NonNullable<PageData['cloud']>;
  export let me: string;

  type Open =
    | { kind: 'add' | 'folder' | 'phone' | 'space' | 'keys' | 'empty' | 'home' }
    | { kind: 'item' | 'share' | 'rename' | 'versions' | 'comments' | 'delete'; item: Item }
    | { kind: 'move' | 'delete-many'; items: Item[] }
    | { kind: 'ask'; folderHash?: string }
    | { kind: 'asked'; request: CloudFileRequest };
  let open: Open | null = null;
  const close = () => (open = null);
  /** Without the header of the site, the way to the account has to be here. */
  const alone = cloudApp();

  // ─── Where we are ───
  const TITLES: Record<string, string> = {
    all: tx('Files'), photos: tx('Photos'), recent: tx('Recent'), big: tx('Biggest files'), starred: tx('Favourites'), shared: tx('Shared'), mine: tx('Shared'),
    trash: tx('Trash'), asks: tx('Ask for files'), activity: tx('Activity'), models: tx('AI Models'), datasets: tx('Datasets')
  };
  const TABS = ['all', 'photos', 'shared', 'mine', 'activity'];
  const NAV: { view: string; icon: IconName; label: string }[] = [
    { view: 'all', icon: 'folder', label: tx('Files') },
    { view: 'photos', icon: 'photo', label: tx('Photos') },
    { view: 'models', icon: 'models', label: tx('AI Models') },
    { view: 'datasets', icon: 'datasets', label: tx('Datasets') },
    { view: 'recent', icon: 'clock', label: tx('Recent') },
    { view: 'starred', icon: 'star', label: tx('Favourites') },
    { view: 'shared', icon: 'people', label: tx('Shared') },
    { view: 'asks', icon: 'inbox', label: tx('Ask for files') },
    { view: 'activity', icon: 'bell', label: tx('Activity') },
    { view: 'trash', icon: 'trash', label: tx('Trash') }
  ];
  $: ({ view, q, type, sort, tree, space, doors, inside, here, folderHash } = cloud);
  $: inFolder = folderHash !== '0';
  $: parent = cloud.breadcrumbs[cloud.breadcrumbs.length - 2];
  $: title = q ? $t('“{words}”', { words: q }) : inFolder ? (cloud.breadcrumbs[cloud.breadcrumbs.length - 1]?.name ?? '') : $t(TITLES[view]);
  /** Phones show a back button on everything that isn't a tab. */
  $: back = inFolder ? address({ folder: parent?.hash ?? '' }) : TABS.includes(view) && !q ? '' : q ? address({ q: '' }) : $l('/cloud');
  $: isList = view !== 'asks' && view !== 'activity' && view !== 'models' && view !== 'datasets';
  $: items = [...cloud.folders, ...cloud.files] as Item[];
  /** With the folder we are in, because that has a menu too. */
  $: known = here ? [...items, here] : items;
  $: empty = isList && !items.length;

  function address(change: Record<string, string>): string {
    const all: Record<string, string> = { view, folder: folderHash === '0' ? '' : folderHash, q, type, sort, ...change };
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(all)) if (value && !(name === 'view' && value === 'all') && !(name === 'sort' && value === 'date_desc')) query.set(name, value);
    return $l(`/cloud${query.size ? `?${query}` : ''}`);
  }
  /** In which folder something is, for lists that go across folders. */
  $: names = new Map(tree.map((f) => [f.hash, f.name]));
  $: place = (item: Item): string => (item.permission !== 'owner' || (view === 'all' && !q && !type) ? '' : (names.get(isFile(item) ? item.folderHash : item.parentHash) ?? ''));
  const folderHref = (hash: string) => address({ folder: hash, q: '', type: '', view: view === 'shared' ? 'shared' : 'all' });
  const go = (change: Record<string, string>) => goto(address(change), { keepFocus: true, noScroll: true, replaceState: true });

  const refresh = () => invalidate('cloud:files');
  let words = '';
  let typing: ReturnType<typeof setTimeout>;
  function search() {
    clearTimeout(typing);
    typing = setTimeout(() => { if (words.trim() !== q) void go({ q: words.trim(), folder: view === 'shared' ? folderHash : '' }); }, 350);
  }

  let look: 'grid' | 'list' = cloud.look as 'grid' | 'list';
  function setLook(next: typeof look) {
    look = next;
    document.cookie = `tb_cloud_look=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  afterNavigate(({ from, to }) => {
    const moved = from?.url.searchParams.get('folder') !== to?.url.searchParams.get('folder') || from?.url.searchParams.get('view') !== to?.url.searchParams.get('view');
    if (moved) { chosen = new Set(); selecting = false; open = null; }
    if (document.activeElement !== field) words = q;
  });

  // ─── One line that says what happened ───
  let said: { text: string; bad?: boolean; undo?: () => void } | null = null;
  let quiet: ReturnType<typeof setTimeout>;
  function say(text: string, more: { bad?: boolean; undo?: () => void } = {}) {
    clearTimeout(quiet);
    said = text ? { text, ...more } : null;
    quiet = setTimeout(() => (said = null), more.undo || more.bad ? 7000 : 3500);
  }

  // ─── Doing something with files and folders ───
  const key = (i: Item) => `${typeOf(i)}:${i.hash}`;
  let selecting = false;
  let chosen = new Set<string>();
  $: picks = items.filter((i) => chosen.has(key(i)));
  $: if (selecting && !items.length) selecting = false;
  function choose(i: Item) {
    selecting = true;
    if (!chosen.delete(key(i))) chosen.add(key(i));
    chosen = chosen;
    if (!chosen.size) selecting = false;
  }
  const stopChoosing = () => { selecting = false; chosen = new Set(); };

  /** The same on everything, and one message at the end. */
  async function each(list: Item[], action: string, more: Record<string, unknown> = {}): Promise<{ done: Item[]; error: string; message: string }> {
    const done: Item[] = [];
    let error = '';
    let message = '';
    for (const i of list) {
      const res = await act(action, { itemType: typeOf(i), hash: i.hash, ...more });
      if (res.ok) { done.push(i); message = res.body.message; } else error = res.error;
    }
    await refresh();
    return { done, error, message };
  }
  async function run(list: Item[], action: string, undo = '') {
    const leave = (action === 'trash' || action === 'unshare-self') && list.some((i) => i.hash === folderHash);
    // First out of the folder. It isn't there any more afterwards.
    if (leave) await goto(back);
    const res = await each(list, action);
    if (res.error) return say($t(res.error), { bad: true });
    stopChoosing();
    say($t(res.message), undo ? { undo: () => void run(res.done, undo) } : {});
  }

  function does(what: Doing, item: Item) {
    const later = open;
    switch (what) {
      case 'save': save(isFile(item) ? fileUrl(item.hash, { save: true }) : zipUrl([{ hash: item.hash, folder: true }])); break;
      case 'star': void run([item], item.starred ? 'unstar' : 'star'); break;
      case 'copy': void run([item], 'copy'); break;
      case 'keep': void run([item], 'save-to-drive'); break;
      case 'leave': void run([item], 'unshare-self'); break;
      case 'trash': void run([item], 'trash', 'restore'); break;
      case 'restore': void run([item], 'restore'); break;
      case 'delete': open = { kind: 'delete', item }; break;
      case 'move': open = { kind: 'move', items: [item] }; break;
      case 'select': selecting = true; break;
      case 'phone': void goto(folderHref(item.hash)).then(() => (open = { kind: 'phone' })); return;
      case 'ask': open = { kind: 'ask', folderHash: item.hash }; break;
      default: open = { kind: what, item };
    }
    if (open === later) open = null;
  }
  /** Sheets get a fresh copy after every change. */
  const fresh = (item: Item, all: Item[]): Item => all.find((i) => i.hash === item.hash) ?? item;

  function saveMany() {
    if (picks.length > MOST_IN_ZIP) return say($t('Pick {n} things at most.', { n: MOST_IN_ZIP }), { bad: true });
    const [only] = picks;
    save(picks.length === 1 && isFile(only) ? fileUrl(only.hash, { save: true }) : zipUrl(picks.map((i) => ({ hash: i.hash, folder: !isFile(i) }))));
    stopChoosing();
  }

  // ─── Looking at a file. The back button closes it ───
  $: looking = ($page.state as App.PageState).file ?? '';
  const look_at = (hash: string) => pushState('', { file: hash });
  function openItem(e: MouseEvent, item: Item) {
    if (!isFile(item)) return;
    e.preventDefault();
    if (item.trashed) open = { kind: 'item', item };
    else look_at(item.hash);
  }

  // ─── Sending ───
  const sender = makeSender({ onDone: () => soon() });
  const { list: going } = sender;
  $: sending = progress($going).left > 0;
  let awake: ((on: boolean) => void) | null = null;
  $: awake?.(sending);
  $: mayAdd = view !== 'trash' && !(inside && inside.permission !== 'edit');
  $: target = view === 'all' || inside ? folderHash : '0';
  $: targetName = target === '0' ? '' : title;

  let photos: HTMLInputElement;
  let camera: HTMLInputElement;
  let anything: HTMLInputElement;
  let directory: HTMLInputElement;
  function pick(what: 'photos' | 'camera' | 'files' | 'directory') {
    open = null;
    ({ photos, camera, files: anything, directory })[what].click();
  }
  function took(e: Event & { currentTarget: HTMLInputElement }) {
    void add(picked(e.currentTarget.files!), target);
    e.currentTarget.value = '';
  }

  async function add(all: Placed[], to: string) {
    const good = all.filter((p) => !isJunk(p.file));
    const made = new Map<string, string>([['', to]]);
    for (const { path } of good) {
      for (let n = 1; n <= path.length; n++) {
        const here = path.slice(0, n).join('/');
        if (made.has(here)) continue;
        const res = await call('POST', '/folders', { name: path[n - 1], parentHash: made.get(path.slice(0, n - 1).join('/')) });
        if (!res.ok) return say($t(res.error), { bad: true });
        made.set(here, res.body.folder.hash);
      }
    }
    for (const [path, hash] of made) sender.add(good.filter((p) => p.path.join('/') === path).map((p) => p.file), hash);
    if (made.size > 1) void refresh();
  }

  // ─── Dragging ───
  const OURS = 'application/x-telebey-cloud';
  let above = '';
  let hovering = false;
  let left: ReturnType<typeof setTimeout>;
  const has = (e: DragEvent, kind: string) => !!e.dataTransfer?.types.includes(kind);
  const folderAt = (e: DragEvent) => (e.target as Element).closest?.<HTMLElement>('[data-key^="folder:"], [data-drop]');
  const hashOf = (el: HTMLElement | null | undefined) => el?.dataset.drop ?? el?.dataset.key?.slice(7) ?? '';

  function grab(e: DragEvent) {
    const row = (e.target as Element).closest?.<HTMLElement>('[data-key]');
    if (!row || !e.dataTransfer) return;
    e.dataTransfer.setData(OURS, chosen.has(row.dataset.key!) ? [...chosen].join(' ') : row.dataset.key!);
    e.dataTransfer.effectAllowed = 'move';
  }
  function hover(e: DragEvent) {
    const ours = has(e, OURS);
    if (!ours && !(has(e, 'Files') && mayAdd)) return;
    e.preventDefault();
    above = hashOf(folderAt(e));
    hovering = !ours;
    clearTimeout(left);
    left = setTimeout(() => { hovering = false; above = ''; }, 250);
  }
  async function drop(e: DragEvent) {
    const ours = has(e, OURS);
    if (!e.dataTransfer || (!ours && !(has(e, 'Files') && mayAdd))) return;
    e.preventDefault();
    const to = hashOf(folderAt(e));
    hovering = false;
    above = '';
    if (!ours) return add(await dropped(e.dataTransfer), to && to !== '0' ? to : target);
    const keys = e.dataTransfer.getData(OURS).split(' ');
    const moved = items.filter((i) => keys.includes(key(i)) && i.hash !== to);
    if (to && moved.length) await move(moved, to);
  }
  async function move(list: Item[], to: string): Promise<string> {
    const res = await each(list, 'move', { targetFolderHash: to });
    if (res.error) { if (!open) say($t(res.error), { bad: true }); return res.error; }
    open = null;
    stopChoosing();
    say($t('Moved.'));
    return '';
  }

  // ─── What others and other screens do shows up by itself ───
  let came: CameIn[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stale = false;
  function soon() {
    if (document.hidden) return void (stale = true);
    timer ??= setTimeout(() => { timer = undefined; void refresh(); }, 600);
  }
  function seen() {
    if (document.hidden || !stale) return;
    stale = false;
    void refresh();
  }
  onMount(() => {
    awake = keepAwake();
    let live: EventSource | null = new EventSource('/api/telebey/cloud/events');
    let missed = false;
    live.addEventListener('cloud', (e) => {
      const news = JSON.parse(e.data) as CloudLiveEvent;
      if (news.type === 'wireless.uploaded' && news.fileHash) came = [{ hash: news.fileHash, name: news.fileName ?? '', from: news.actor ?? '' }, ...came].slice(0, 200);
      soon();
    });
    // After a while without a connection there can be news we never heard.
    live.addEventListener('error', () => (missed = true));
    live.addEventListener('ready', () => { if (missed) soon(); missed = false; });
    return () => { live?.close(); live = null; clearTimeout(timer); clearTimeout(quiet); clearTimeout(typing); awake?.(false); };
  });
  $: if (open?.kind !== 'phone' && came.length) came = [];

  function leaving(e: BeforeUnloadEvent) {
    if (sending) e.preventDefault();
  }

  // ─── Small pictures for photos that came without one ───
  const tried = new Set<string>();
  const MOST_TO_FETCH = 12 * 1024 * 1024;
  onMount(() => {
    let stopped = false;
    const saving = !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    async function fill() {
      while (!stopped) {
        const f = cloud.files.find(
          (x) => !x.thumb && !x.trashed && x.permission !== 'view' && !tried.has(x.hash + x.updatedAt) && (x.preview === 'video' || (x.preview === 'image' && x.sizeBytes <= MOST_TO_FETCH))
        );
        if (f && !saving && !document.hidden && !sending) {
          tried.add(f.hash + f.updatedAt);
          const small = await smallPicture(fileUrl(f.hash), f.preview as 'image' | 'video');
          if (small && (await saveSmallPicture(f, small))) { f.thumb = true; cloud = cloud; }
        } else await new Promise((done) => setTimeout(done, 1500));
      }
    }
    void fill();
    return () => (stopped = true);
  });

  // ─── Its own icon on the home screen of a phone ───
  const NOTE = 'tb_cloud_home';
  let homeTip = false;
  onMount(() => {
    try { homeTip = matchMedia('(pointer: coarse)').matches && !matchMedia('(display-mode: standalone)').matches && !localStorage.getItem(NOTE); } catch {}
    return waitForInstaller();
  });
  function noHome() {
    homeTip = false;
    try { localStorage.setItem(NOTE, '1'); } catch {}
  }

  // ─── Messages ───
  let marked = false;
  $: if (view === 'activity' && cloud.unread && !marked && typeof window !== 'undefined') {
    marked = true;
    void call('PATCH', '/notifications').then((res) => { marked = false; if (res.ok) cloud.unread = 0; });
  }
  async function forget(n: CloudNotification) {
    const res = await call('DELETE', `/notifications?id=${n.id}`);
    if (!res.ok) return say($t(res.error), { bad: true });
    await refresh();
  }
  async function follow(n: CloudNotification) {
    // It can be a file of my own, or one that somebody shared with me.
    const from = n.fromName ? 'shared' : 'all';
    if (n.itemType === 'folder') await goto($l(`/cloud?view=shared&folder=${n.itemHash}`));
    else {
      await goto($l(from === 'shared' ? '/cloud?view=shared' : '/cloud?view=recent'));
      await tick();
      if (cloud.files.some((f) => f.hash === n.itemHash)) look_at(n.itemHash);
      else if (from === 'shared') await goto($l('/cloud?view=recent')).then(() => cloud.files.some((f) => f.hash === n.itemHash) && look_at(n.itemHash));
    }
  }

  // ─── Keys ───
  let field: HTMLInputElement;
  function shortcut(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || open || looking || (e.target as Element).closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === '/' && isList) { e.preventDefault(); field?.focus(); }
    else if (e.key === 'u' && mayAdd) pick('files');
    // Otherwise the letter lands in the name.
    else if (e.key === 'n' && mayAdd && isList) { e.preventDefault(); open = { kind: 'folder' }; }
    else if (e.key === 'Escape' && selecting) stopChoosing();
  }

  $: viewed = view === 'photos' ? cloud.files : cloud.files.filter((f) => !f.trashed);
</script>

<svelte:window on:keydown={shortcut} on:beforeunload={leaving} on:dragstart={grab} on:dragover={hover} on:drop={drop} on:focus={seen} />
<svelte:document on:visibilitychange={seen} />

<input type="file" hidden multiple accept="image/*,video/*" bind:this={photos} on:change={took} />
<input type="file" hidden accept="image/*" capture="environment" bind:this={camera} on:change={took} />
<input type="file" hidden multiple accept={cloud.accept} bind:this={anything} on:change={took} />
<input type="file" hidden multiple webkitdirectory bind:this={directory} on:change={took} />

<div class="cl drive" class:top={view === 'all' && !inFolder && !q}>
  <div class="tb-container in">
    <header class:sub={!!back}>
      {#if back}<a class="cl-round back" href={back} aria-label={$t('Back')}><Icon name="back" /></a>{/if}
      <h1 dir="auto">{title}</h1>
      <div class="tools">
        {#if isList && items.length}<button type="button" class="pill" class:hide={!!here && !selecting} on:click={() => (selecting ? stopChoosing() : (selecting = true))}>{selecting ? $t('Done') : $t('Select')}</button>{/if}
        {#if here && !q}<button type="button" class="cl-round" aria-label={$t('More about {name}', { name: here.name })} aria-haspopup="dialog" on:click={() => here && (open = { kind: 'item', item: here })}><Icon name="more" /></button>{/if}
        {#if mayAdd && isList}
          {#if doors.phone && !inside}<button type="button" class="btn btn--white wide" on:click={() => (open = { kind: 'phone' })}><Icon name="qr" size={20} />{$t('From your phone')}</button>{/if}
          {#if view === 'all' || inside}<button type="button" class="btn btn--white wide" on:click={() => (open = { kind: 'folder' })}><Icon name="folder-plus" size={20} />{$t('New folder')}</button>{/if}
          <button type="button" class="btn wide" aria-haspopup="dialog" on:click={() => (open = { kind: 'add' })}><Icon name="plus" size={20} />{$t('Add')}</button>
        {:else if view === 'asks' && doors.requests}
          <button type="button" class="btn wide" on:click={() => (open = { kind: 'ask' })}><Icon name="plus" size={20} />{$t('Make a page')}</button>
        {/if}
        {#if $alone && !back && !selecting}<a class="cl-round me" href={$l('/account')} aria-label={$t('My account')}>{(me.trim()[0] ?? 'T').toUpperCase()}</a>{/if}
      </div>
    </header>

    <aside>
      <SpaceCard {space} onopen={() => (open = { kind: 'space' })} />
      <nav class="cl-card" aria-label={$t('Telebey Cloud')}>
        {#each NAV as n (n.view)}
          <a class="cl-row cl-row--icon" href={$l(n.view === 'all' ? '/cloud' : `/cloud?view=${n.view}`)} data-drop={n.view === 'all' ? '0' : undefined} class:over={n.view === 'all' && above === '0'} aria-current={view === n.view || (n.view === 'shared' && view === 'mine') ? 'page' : undefined}>
            <Icon name={n.icon} /><span class="grow">{$t(n.label)}</span>{#if n.view === 'activity' && cloud.unread}<b class="badge">{cloud.unread}</b>{/if}
          </a>
        {/each}
        {#if doors.api}<button type="button" class="cl-row cl-row--icon" on:click={() => (open = { kind: 'keys' })}><Icon name="key" /><span class="grow">{$t('Keys for programs')}</span></button>{/if}
      </nav>
    </aside>

    <div class="main" aria-busy={!!$navigating}>
      {#if cloud.onHold}
        <div class="cl-card hold"><img src="/stickers/do-not-disturb.svg" alt="" width="130" height="130" /><p>{$t('Your Telebey Cloud is on hold. Message support for help.')}</p><a class="btn" href={$l('/mail')}>{$t('Message support')}</a></div>
      {:else}
        {#if view === 'shared' || view === 'mine'}
          {#if !inFolder}
            <div class="cl-tabs"><a href={address({ view: 'shared', folder: '' })} aria-current={view === 'shared' ? 'page' : undefined}>{$t('With me')}</a><a href={address({ view: 'mine', folder: '' })} aria-current={view === 'mine' ? 'page' : undefined}>{$t('By me')}</a></div>
          {/if}
        {/if}

        {#if inFolder && !q}
          <nav class="way" aria-label={$t('The folders you’re in')}>
            <a href={address({ folder: '' })} data-drop={inside ? undefined : '0'} class:over={above === '0'}>{$t(TITLES[view])}</a>
            {#each cloud.breadcrumbs as b, i (b.hash)}
              <Icon name="next" size={16} />
              {#if i < cloud.breadcrumbs.length - 1}<a href={address({ folder: b.hash })} data-drop={inside ? undefined : b.hash} class:over={above === b.hash} dir="auto">{b.name}</a>{:else}<span aria-current="page" dir="auto">{b.name}</span>{/if}
            {/each}
          </nav>
        {/if}
        {#if inside}<p class="cl-fine from">{$t('From {name}', { name: inside.from })} · {inside.permission === 'edit' ? $t('You can add and change things.') : $t('You can look and save.')}</p>{/if}

        {#if view === 'all' && !inFolder && !q && !type}
          <div class="tiles">
            <a href={$l('/cloud?view=models')}><Icon name="models" />{$t('AI Models')}</a>
            <a href={$l('/cloud?view=datasets')}><Icon name="datasets" />{$t('Datasets')}</a>
            <a href={$l('/cloud?view=starred')}><Icon name="star" />{$t('Favourites')}</a>
            {#if doors.requests}<a href={$l('/cloud?view=asks')}><Icon name="inbox" />{$t('Ask for files')}</a>{/if}
            <a href={$l('/cloud?view=trash')}><Icon name="trash" />{$t('Trash')}</a>
          </div>
        {/if}

        {#if isList && (items.length || q || type)}
          <form class="find" role="search" action={$l('/cloud')} on:submit|preventDefault={() => { clearTimeout(typing); void go({ q: words.trim(), folder: view === 'shared' ? folderHash : '' }); }}>
            {#if view !== 'all'}<input type="hidden" name="view" value={view} />{/if}
            <label class="box"><Icon name="search" size={20} /><input type="search" name="q" bind:this={field} bind:value={words} on:input={search} dir="auto" autocomplete="off" autocapitalize="off" enterkeyhint="search" placeholder={view === 'all' ? $t('Search your Cloud') : $t('Search')} aria-label={$t('Search')} /></label>
            {#if view !== 'photos' && view !== 'recent' && view !== 'big'}
              <div class="how">
                <select class="cl-pick" value={sort} aria-label={$t('In what order')} on:change={(e) => go({ sort: e.currentTarget.value })}>
                  <option value="date_desc">{$t('Newest first')}</option>
                  <option value="name_asc">{$t('A to Z')}</option>
                  <option value="name_desc">{$t('Z to A')}</option>
                  <option value="size_desc">{$t('Biggest first')}</option>
                  <option value="size_asc">{$t('Smallest first')}</option>
                </select>
                <select class="cl-pick" value={type} aria-label={$t('What kind')} on:change={(e) => go({ type: e.currentTarget.value })}>
                  <option value="">{$t('Everything')}</option>
                  <option value="image">{$t('Photos')}</option>
                  <option value="media">{$t('Video and sound')}</option>
                  <option value="document">{$t('Documents')}</option>
                  <option value="archive">{$t('ZIP files')}</option>
                </select>
                {#if items.length}<button type="button" class="cl-plain many" on:click={() => (selecting ? stopChoosing() : (selecting = true))}>{selecting ? $t('Done') : $t('Select')}</button>{/if}
                <button type="button" class="swap" aria-label={look === 'grid' ? $t('Show as a list') : $t('Show as pictures')} on:click={() => setLook(look === 'grid' ? 'list' : 'grid')}><Icon name={look === 'grid' ? 'list' : 'grid'} size={22} /></button>
              </div>
            {/if}
          </form>
        {/if}

        {#if view === 'trash' && items.length}
          <div class="note"><p class="cl-fine">{$t('Things stay here until you delete them. They still take up space.')}</p><button type="button" class="cl-plain bad" on:click={() => (open = { kind: 'empty' })}>{$t('Empty the trash')}</button></div>
        {/if}

        {#if empty}
          <div class="message none">
            {#if q || type}
              <p>{$t('Nothing found.')}</p>
              <a class="btn btn--white" href={address({ q: '', type: '' })}>{$t('Show everything')}</a>
            {:else if view === 'trash'}<img src="/stickers/paid.svg" alt="" width="150" height="150" /><p>{$t('The trash is empty.')}</p>
            {:else if view === 'starred'}<img src="/stickers/love.svg" alt="" width="150" height="150" /><p>{$t('Tap … beside a file and choose Favourite. Then you find it here.')}</p>
            {:else if view === 'shared' && !inFolder}<img src="/stickers/hello.svg" alt="" width="150" height="150" />
              {#if $page.data.user?.confirm}<p>{$t('Confirm your email address first. Then you see here what others share with you.')}</p><a class="btn" href={$l('/profile#email')}>{$t('Confirm my address')}</a>
              {:else}<p>{$t('What others share with {email} shows up here.', { email: $page.data.user?.email ?? '' })}</p>{/if}
            {:else if view === 'mine'}<img src="/stickers/hello.svg" alt="" width="150" height="150" /><p>{$t('You don’t share anything yet.')}</p>
            {:else if !mayAdd}<p>{$t('This folder is empty.')}</p>
            {:else}
              <img src="/brand/bey-cloud.svg" alt="" width="190" height="169" />
              <p>{view === 'photos' ? $t('Your photos and videos show up here, whatever folder they are in.') : inFolder ? $t('This folder is empty.') : $t('Put your first photos or files in.')}</p>
              <div class="btn-row">
                <button type="button" class="btn" on:click={() => (open = { kind: 'add' })}><Icon name="plus" size={20} />{$t('Add')}</button>
                {#if doors.phone && !inside}<button type="button" class="btn btn--white" on:click={() => (open = { kind: 'phone' })}><Icon name="qr" size={20} />{$t('From your phone')}</button>{/if}
              </div>
            {/if}
          </div>
        {:else if view === 'photos'}
          <PhotoWall files={cloud.files} {selecting} {chosen} onopen={(f) => look_at(f.hash)} onchoose={choose} />
        {:else if isList}
          {#each [{ name: $t('Folders'), list: cloud.folders }, { name: $t('Files'), list: cloud.files }].filter((g) => g.list.length) as g (g.name)}
            <section>
              {#if cloud.folders.length && cloud.files.length}<h2>{g.name}</h2>{/if}
              <ul class={look === 'grid' ? 'grid' : 'cl-card'}>
                {#each g.list as item (item.hash)}
                  <ItemRow
                    {item} href={isFile(item) ? '' : folderHref(item.hash)} tile={look === 'grid'} {selecting} chosen={chosen.has(key(item))} over={above === item.hash} place={place(item)}
                    onopen={(e) => (item.trashed && !isFile(item) ? (e.preventDefault(), (open = { kind: 'item', item })) : openItem(e, item))} onmenu={() => (open = { kind: 'item', item })} onchoose={() => choose(item)}
                  />
                {/each}
              </ul>
            </section>
          {/each}
        {:else if view === 'asks'}
          <p class="cl-fine">{$t('Make a page and send it to others. What they put on it lands in a folder of yours.')}</p>
          {#if cloud.requests.length}
            <ul class="cl-card">
              {#each cloud.requests as r (r.hash)}
                <li class="cl-row cl-row--icon flat">
                  <button type="button" class="cl-row cl-row--icon" aria-haspopup="dialog" on:click={() => (open = { kind: 'asked', request: r })}>
                    <Icon name="inbox" /><span class="grow" dir="auto">{r.title}<small>{r.closed ? $t('Closed') : r.uploadsCount ? $t('{n} files came in', { n: r.uploadsCount }) : $t('Nothing came in yet')}{r.deadline && !r.closed ? ` · ${$t('Last day {day}', { day: $date(r.deadline) })}` : ''}</small></span><Icon name="next" size={20} />
                  </button>
                </li>
              {/each}
            </ul>
          {:else if doors.requests}
            <div class="message none"><img src="/stickers/call-me.svg" alt="" width="150" height="150" /><p>{$t('Collect photos of a party, or papers from a customer. Nobody needs an account.')}</p><button type="button" class="btn" on:click={() => (open = { kind: 'ask' })}>{$t('Make a page')}</button></div>
          {/if}
        {:else if view === 'models' || view === 'datasets'}
          <CatalogHub
            mode={view}
            models={cloud.models ?? []}
            datasets={cloud.datasets ?? []}
            signedIn={true}
            userId={$page.data.user?.id ?? ''}
            isAdmin={$page.data.user?.role === 'admin'}
            embedded={true}
            onSavedToCloud={(name) => {
              say($t('Saved {name} to your Cloud Files.', { name }));
              void refresh();
            }}
          />
        {:else}
          <ActivityList notes={cloud.notes} activity={cloud.activity} {me} onremove={forget} onopen={follow} />
          {#if !cloud.notes.length && !cloud.activity.length}<div class="message none"><img src="/stickers/typing.svg" alt="" width="150" height="150" /><p>{$t('Nothing happened yet.')}</p></div>{/if}
        {/if}

        {#if homeTip && view === 'all' && !inFolder && !q && !$alone}
          <div class="cl-card home">
            <button type="button" class="cl-row" aria-haspopup="dialog" on:click={() => (open = { kind: 'home' })}><img src="/brand/cloud-icon.svg" alt="" width="44" height="44" /><span class="grow">{$t('Put Cloud on your home screen')}<small>{$t('Then it opens like an app.')}</small></span></button>
            <button type="button" class="off" aria-label={$t('Don’t show this again')} on:click={noHome}><Icon name="close" size={18} /></button>
          </div>
        {/if}
        {#if cloud.more}<a class="btn btn--white more" href={address({ pages: String(cloud.pages + 1) })} data-sveltekit-noscroll data-sveltekit-replacestate>{$t('Show more')}</a>{/if}
      {/if}
    </div>
  </div>

  {#if selecting}
    <div class="chosen" role="region" aria-label={$t('What you picked')}>
      <div><strong role="status">{$t('{n} picked', { n: picks.length })}</strong><button type="button" class="cl-plain" on:click={() => (chosen = picks.length === items.length ? new Set() : new Set(items.map(key)))}>{picks.length === items.length ? $t('None') : $t('All')}</button></div>
      <div class="doing">
        {#if view === 'trash'}
          <button type="button" disabled={!picks.length} on:click={() => run(picks, 'restore')}><Icon name="undo" />{$t('Put back')}</button>
          <button type="button" class="bad" disabled={!picks.length} on:click={() => (open = { kind: 'delete-many', items: picks })}><Icon name="trash" />{$t('Delete')}</button>
        {:else}
          <button type="button" disabled={!picks.length} on:click={saveMany}><Icon name="download" />{$t('Download')}</button>
          {#if view !== 'shared'}
            <button type="button" disabled={!picks.length} on:click={() => (open = { kind: 'move', items: picks })}><Icon name="move" />{$t('Move')}</button>
            <button type="button" class="bad" disabled={!picks.length} on:click={() => run(picks, 'trash', 'restore')}><Icon name="trash" />{$t('Trash')}</button>
          {/if}
        {/if}
      </div>
    </div>
  {:else}
    <CloudBar at={view} unread={cloud.unread} onadd={() => (open = view === 'asks' && doors.requests ? { kind: 'ask' } : { kind: 'add' })} />
    <GoingCard {sender} />
  {/if}
  {#if hovering}<div class="catch" aria-hidden="true"><p>{above && above !== '0' ? $t('Let go to put it in that folder') : targetName ? $t('Let go to put it in “{folder}”', { folder: targetName }) : $t('Let go to add it to your Files')}</p></div>{/if}
  <div class="said" class:up={selecting || $going.length > 0} role="status">{#if said}<p class:bad={said.bad}>{said.text}{#if said.undo}<button type="button" on:click={() => { const back = said?.undo; said = null; back?.(); }}>{$t('Undo')}</button>{/if}</p>{/if}</div>
</div>

{#if looking}
  <Viewer files={viewed} hash={looking} ongo={(hash) => replaceState('', { file: hash })} onclose={() => history.back()} onmenu={(f) => (open = { kind: 'item', item: cloud.files.find((x) => x.hash === f.hash) ?? (f as CloudFile) })} />
{/if}

{#if open?.kind === 'add'}<AddSheet {doors} folders={mayAdd} onpick={pick} ondo={(what) => (open = what === 'ask' ? { kind: 'ask', folderHash: view === 'all' && inFolder ? folderHash : '' } : { kind: what })} onclose={close} />
{:else if open?.kind === 'item'}{#key open.item.hash} <ItemSheet item={fresh(open.item, known)} here={open.item.hash === folderHash && items.length > 0} {tree} {doors} ondo={(what) => open?.kind === 'item' && does(what, fresh(open.item, known))} onclose={close} />{/key}
{:else if open?.kind === 'share'}<ShareSheet item={fresh(open.item, known)} {doors} onchange={refresh} onclose={close} />
{:else if open?.kind === 'versions'}<VersionsSheet item={open.item} onchange={(text) => { say(text); void refresh(); }} onclose={close} />
{:else if open?.kind === 'comments'}<CommentsSheet item={open.item} onclose={close} />
{:else if open?.kind === 'move'}<MoveSheet items={open.items} {tree} onmove={(to) => move(open?.kind === 'move' ? open.items : [], to)} onclose={close} />
{:else if open?.kind === 'phone'}<PhoneSheet folder={{ hash: target, name: targetName }} {came} onclose={close} />
{:else if open?.kind === 'space'}<SpaceSheet {space} onempty={() => (open = { kind: 'empty' })} onclose={close} />
{:else if open?.kind === 'keys'}<KeysSheet onclose={close} />
{:else if open?.kind === 'home'}<HomeSheet onclose={close} />
{:else if open?.kind === 'ask'}<AskSheet {tree} folderHash={open.folderHash} ondone={async (request) => { await goto($l('/cloud?view=asks'), { invalidateAll: true }); open = { kind: 'asked', request }; }} onclose={close} />
{:else if open?.kind === 'asked'}<AskedSheet request={cloud.requests.find((r) => open?.kind === 'asked' && r.hash === open.request.hash) ?? open.request} onchange={async (text) => { await refresh(); if (text) say(text); }} onclose={close} />
{:else if open?.kind === 'folder'}
  <NameSheet title={$t('New folder')} label={$t('Name')} button={$t('Make the folder')} onsave={async (name) => { const res = await call('POST', '/folders', { name, parentHash: target }); if (res.ok) { open = null; await refresh(); } return res.error; }} onclose={close} />
{:else if open?.kind === 'rename'}
  {@const item = open.item}
  <NameSheet title={$t('Rename')} label={$t('Name')} button={$t('Save')} value={item.name} ext={isFile(item) ? item.ext : ''} onsave={async (name) => { const res = await each([item], 'rename', { name }); if (!res.error) open = null; return res.error; }} onclose={close} />
{:else if open?.kind === 'empty'}
  <SureSheet title={$t('Empty the trash?')} text={$t('Everything in it is gone for good. Nobody can get it back.')} button={$t('Empty it')} onyes={async () => { const res = await act('empty-trash'); if (res.ok) { open = null; await refresh(); say($t(res.body.message)); } return res.error; }} onclose={close} />
{:else if open && (open.kind === 'delete' || open.kind === 'delete-many')}
  {@const gone = 'items' in open ? open.items : [open.item]}
  <SureSheet title={$t('Delete for good?')} text={gone.length === 1 ? $t('“{name}” is gone for good. Nobody can get it back.', { name: gone[0].name }) : $t('These {n} things are gone for good. Nobody can get them back.', { n: gone.length })} button={$t('Delete')} onyes={async () => { const res = await each(gone, 'delete'); if (!res.error) { open = null; stopChoosing(); say($t(res.message)); } return res.error; }} onclose={close} />
{/if}

<style>
  .drive { min-height: 75vh; padding-block: 1.75rem 4.5rem; }
  .many { min-height: 2.75rem; padding-inline: 0.5rem; }
  .in { display: grid; grid-template-columns: 17.5rem minmax(0, 1fr); grid-template-areas: 'side head' 'side main'; grid-template-rows: auto 1fr; gap: 1.1rem 2rem; align-items: start; }
  header { grid-area: head; display: flex; align-items: center; gap: 0.75rem; min-height: 3rem; }
  h1 { flex: 1; min-width: 0; padding-block: 0.1em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tools { display: flex; align-items: center; gap: 0.6rem; }
  .pill { min-height: 2.75rem; padding: 0.3rem 1.05rem; border: 0; border-radius: 99px; background: #fff; box-shadow: 0 1px 3px rgb(16 32 58 / 0.1); font-weight: 600; white-space: nowrap; }
  .me { background: var(--deep); color: #fff; font-weight: 700; font-size: 1.1rem; }
  .me:hover { background: var(--deep-hover); }
  .tools .btn { min-height: 2.75rem; padding: 0.3rem 1.05rem; white-space: nowrap; }

  aside { grid-area: side; position: sticky; top: 92px; display: grid; gap: 1rem; }
  aside .cl-row { min-height: 3rem; }
  aside [aria-current] { background: var(--pale); font-weight: 700; }
  aside .over, .way .over { background: var(--pale); box-shadow: inset 0 0 0 2px var(--blue); }
  .badge { min-width: 1.4rem; padding: 0 0.4rem; border-radius: 99px; background: #d92d20; color: #fff; font-size: 0.8rem; line-height: 1.4rem; text-align: center; }

  .main { grid-area: main; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.1rem; }
  section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  h2 { padding-inline: 0.25rem; }
  .cl-tabs { max-width: 22rem; }
  .way { display: flex; flex-wrap: wrap; align-items: center; gap: 0.15rem; color: var(--muted); }
  .way > :not(:global(svg)) { padding: 0.15rem 0.4rem; border-radius: 8px; overflow-wrap: anywhere; }
  .way a { color: var(--deep); font-weight: 600; }
  .way a:hover { background: #fff; }
  .from { padding-inline: 0.4rem; margin-top: -0.6rem; }

  .find { display: flex; align-items: center; gap: 0.75rem; }
  .box { flex: 1; min-width: 0; display: flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; padding-inline: 0.9rem; border-radius: 99px; background: #e4e6ec; color: var(--muted); }
  .box input { flex: 1; min-width: 0; min-height: 2.75rem; padding: 0; border: 0; background: none; color: var(--ink); outline: none; }
  .box input::placeholder { color: var(--muted); opacity: 1; }
  .box:focus-within { background: #fff; box-shadow: 0 0 0 3px var(--blue); }
  .how { display: flex; align-items: center; gap: 0.25rem; }
  .how select { text-align: start; font-weight: 600; }
  .swap { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; margin-inline-start: auto; padding: 0; border: 0; background: none; color: var(--deep); }

  .tiles { display: none; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 0.6rem; }
  .tiles a { display: grid; justify-items: center; align-content: center; gap: 0.3rem; min-height: 4.6rem; padding: 0.5rem 0.25rem; border-radius: 20px; background: #fff; font-size: 0.92rem; font-weight: 600; line-height: 1.2; text-align: center; }
  .tiles :global(svg) { color: var(--deep); }

  .note { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.25rem 1rem; padding-inline: 0.25rem; }
  .bad { color: var(--error); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 0.85rem; }
  .flat { padding: 0; }
  .flat > button { --inset: 100%; min-height: 4rem; }
  .none { padding-block: 2.5rem; }
  .none img { width: 150px; }
  .none p { max-width: 24rem; font-size: 1.05rem; color: var(--ink); }
  .hold { display: grid; justify-items: center; gap: 1rem; padding: 2.5rem 1.5rem; text-align: center; }
  .none img[src*='brand'] { width: 190px; height: auto; }
  .more { justify-self: center; }
  .home { display: flex; align-items: center; }
  .off { flex: none; display: grid; place-items: center; width: 3rem; height: 3rem; padding: 0; border: 0; background: none; color: var(--muted); }

  .chosen { position: fixed; z-index: 41; bottom: max(1rem, env(safe-area-inset-bottom)); inset-inline: 0.75rem; display: grid; gap: 0.25rem; max-width: 27rem; margin-inline: auto; padding: 0.6rem 0.5rem 0.4rem; border-radius: 26px; background: #fff; box-shadow: 0 0 0 0.5px rgb(16 32 58 / 0.14), 0 12px 40px rgb(16 32 58 / 0.26); }
  .chosen > div:first-child { display: flex; justify-content: space-between; align-items: center; padding-inline: 0.8rem; }
  .doing { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
  .doing button { display: grid; justify-items: center; gap: 0.15rem; min-height: 3.5rem; padding: 0.35rem; border: 0; border-radius: 18px; background: none; color: var(--deep); font-size: 0.86rem; font-weight: 600; }
  .doing button:hover:enabled { background: #f2f4f8; }
  .doing .bad { color: var(--error); }
  .doing button:disabled { color: #8b98ab; cursor: default; }

  .catch { position: fixed; z-index: 60; inset: 0.75rem; display: grid; place-items: center; border: 4px dashed var(--deep); border-radius: 32px; background: rgb(234 244 254 / 0.75); pointer-events: none; }
  .catch p { padding: 0.8rem 1.4rem; border-radius: 99px; background: var(--deep); color: #fff; font-size: 1.15rem; font-weight: 700; }
  .said { position: fixed; z-index: 42; inset-inline: 0.75rem; bottom: 1.5rem; display: grid; justify-items: center; pointer-events: none; }
  .said.up { bottom: 6rem; }
  .said p { display: flex; align-items: center; gap: 0.9rem; padding: 0.7rem 1.2rem; border-radius: 22px; background: var(--ink); color: #fff; font-weight: 600; box-shadow: 0 10px 32px rgb(16 32 58 / 0.3); pointer-events: auto; }
  .said p.bad { background: var(--error); }
  .said button { padding: 0.2rem 0; border: 0; background: none; color: var(--yellow); font-weight: 700; }
  @media (prefers-reduced-motion: no-preference) {
    .said p, .chosen { animation: rise 220ms ease-out; }
    @keyframes rise { from { opacity: 0; transform: translateY(12px); } }
  }

  @media (max-width: 860px) {
    .drive { padding-block: 1.1rem 2.5rem; }
    .in { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'head' 'main'; grid-template-rows: none; gap: 0.9rem; }
    aside { display: none; }
    .top .in { grid-template-areas: 'head' 'side' 'main'; }
    .top aside { display: block; position: static; }
    aside nav, .wide, .way, .many, .hide { display: none; }
    .tiles { display: grid; }
    header.sub { display: grid; grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr); }
    header.sub h1 { font-size: 1.12rem; text-align: center; }
    header.sub .tools { justify-self: end; }
    .find { flex-direction: column; align-items: stretch; gap: 0.15rem; }
    .cl-tabs { max-width: none; }
    .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem; }
    .chosen { bottom: max(0.75rem, env(safe-area-inset-bottom)); max-width: 30rem; }
    .said { bottom: calc(max(0.75rem, env(safe-area-inset-bottom)) + 4.4rem); }
    .said.up { bottom: calc(max(0.75rem, env(safe-area-inset-bottom)) + 8.6rem); }
    .from { margin-top: 0; }
  }
  @media (min-width: 861px) { .back, .pill { display: none; } }
</style>
