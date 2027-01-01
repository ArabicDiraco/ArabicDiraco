<script lang="ts">
  import type { CloudFile } from '$lib/server/cloudFiles';
  import { lang, t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import Pic from './Pic.svelte';
  import { fileUrl } from './what';

  /** All photos and videos by month, whatever folder they are in. */
  export let files: CloudFile[];
  export let selecting = false;
  export let chosen: Set<string>;
  export let onopen: (file: CloudFile) => void;
  export let onchoose: (file: CloudFile) => void;

  $: month = new Intl.DateTimeFormat($lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' });
  $: months = files.reduce<{ name: string; files: CloudFile[] }[]>((all, f) => {
    const name = month.format(new Date(f.takenAt));
    const last = all[all.length - 1];
    if (last?.name === name) last.files.push(f);
    else all.push({ name, files: [f] });
    return all;
  }, []);
</script>

{#each months as m (m.name)}
  <section>
    <h2>{m.name}</h2>
    <ul>
      {#each m.files as f (f.hash)}
        {@const on = chosen.has(`file:${f.hash}`)}
        <li class:on>
          <a
            href={fileUrl(f.hash)} aria-label={f.name} aria-current={on ? 'true' : undefined} draggable="false"
            on:click={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); selecting ? onchoose(f) : onopen(f); }}
          ><Pic item={f} fill /></a>
          {#if f.starred}<span class="star"><Icon name="star" size={16} filled /><span class="sr-only">{$t('Favourite')}</span></span>{/if}
          {#if selecting}<span class="tick" class:on aria-hidden="true">{#if on}<Icon name="check" size={16} />{/if}</span>{/if}
        </li>
      {/each}
    </ul>
  </section>
{/each}

<style>
  section { display: grid; gap: 0.6rem; }
  h2 { padding-inline: 0.25rem; }
  ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: 3px; border-radius: 22px; overflow: hidden; }
  li { position: relative; aspect-ratio: 1; background: #e6eaf0; }
  a { display: block; height: 100%; }
  a:focus-visible { outline-offset: -4px; }
  li.on a { padding: 0.5rem; background: var(--pale); }
  .star { position: absolute; bottom: 0.4rem; inset-inline-start: 0.4rem; color: #fff; filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.6)); }
  .tick { position: absolute; top: 0.45rem; inset-inline-end: 0.45rem; display: grid; place-items: center; width: 1.5rem; height: 1.5rem; border: 2px solid #fff; border-radius: 50%; background: rgb(16 32 58 / 0.3); color: #fff; pointer-events: none; }
  .tick.on { background: var(--deep); }
  @media (max-width: 860px) {
    ul { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; margin-inline: calc(var(--gutter) * -1); border-radius: 0; }
  }
</style>
