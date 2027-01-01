<script lang="ts" context="module">
  /** What a file or folder looks like: its own small picture, or a card in the colour of its kind. */
  export interface Pictured { hash: string; ext?: string; fileType?: string; thumb?: boolean; updatedAt?: string }

  const COLOURS: Record<string, string> = {
    pdf: '#ff8a70', xls: '#7fdcc0', xlsx: '#7fdcc0', csv: '#7fdcc0', numbers: '#7fdcc0', ods: '#7fdcc0', ppt: '#ffc72c', pptx: '#ffc72c', key: '#ffc72c', odp: '#ffc72c',
    image: '#c4eee1', video: '#10203a', audio: '#ffd3c8', document: '#bcdcfb', archive: '#ccd5e1', code: '#ccd5e1', other: '#ccd5e1'
  };
</script>

<script lang="ts">
  export let item: Pictured;
  /** The link that a visitor came with. */
  export let link = '';
  /** For big tiles: the picture fills all there is. */
  export let fill = false;

  let broken = '';
  $: kind = item.fileType ?? '';
  $: ext = item.ext ?? '';
  $: src = item.thumb ? `/api/telebey/cloud/thumb/${item.hash}?v=${Date.parse(item.updatedAt ?? '')}${link ? `&link=${link}` : ''}` : '';
</script>

<span class="pic" class:fill>
  {#if item.fileType === undefined}
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#0b62c4" d="M9 8h9.5a4 4 0 0 1 2.8 1.2L25 13h14a5 5 0 0 1 5 5v18H4V13a5 5 0 0 1 5-5Z" />
      <path fill="#2296f3" d="M4 19.5h29.4a3 3 0 0 1 2.1.9l7.6 7.6a3 3 0 0 1 .9 2.1V36a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z" />
    </svg>
  {:else if src && broken !== src}
    <img {src} alt="" loading="lazy" decoding="async" draggable="false" on:error={() => (broken = src)} />
    {#if kind === 'video'}<svg class="play" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="rgb(16 32 58 / 0.62)" /><path fill="#fff" d="M9.5 7.3v9.4l7.3-4.7Z" /></svg>{/if}
  {:else}
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path fill={COLOURS[ext] ?? COLOURS[kind] ?? COLOURS.other} d="M14 3h14.3a4 4 0 0 1 2.8 1.2l7.7 7.7a4 4 0 0 1 1.2 2.8V39a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V9a6 6 0 0 1 6-6Z" />
      {#if kind === 'video'}<path fill="#fff" d="M20 17.5v13l10.5-6.5Z" />
      {:else if kind === 'image'}<path fill="none" stroke="#10203a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="m14.5 33 6.5-7 4.5 4.5 3-3 5 5.5M29 19.5v.1" />
      {:else if kind === 'audio'}<path fill="none" stroke="#10203a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M20.5 31V18.5l9-2V29M20.5 31a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0ZM29.5 29a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0Z" />
      {:else}<text x="24" y="30" text-anchor="middle" font-size={ext.length > 3 ? 9 : 11} font-weight="800" fill="#10203a">{ext.slice(0, 5).toUpperCase()}</text>{/if}
    </svg>
  {/if}
</span>

<style>
  .pic { flex: none; position: relative; display: grid; place-items: center; width: 3rem; height: 3rem; }
  svg { width: 100%; height: 100%; display: block; }
  text { font-family: var(--font-sans); }
  img { width: 100%; height: 100%; object-fit: cover; border-radius: 12px; background: #e6eaf0; }
  .play { position: absolute; width: 1.35rem; height: 1.35rem; }
  .fill { width: 100%; height: 100%; }
  .fill > svg:not(.play) { width: min(45%, 5rem); height: auto; }
  .fill img { border-radius: 0; }
  .fill .play { width: 2.4rem; height: 2.4rem; }
</style>
