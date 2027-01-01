<script lang="ts">
  import type { CloudActivityEntry } from '$lib/server/cloudFiles';
  import type { CloudNotification } from '$lib/server/cloudStore';
  import { date, t, tx } from '$lib/i18n';
  import { ago } from '$lib/usage';
  import Icon, { type IconName } from './Icon.svelte';

  /** Messages about what others did, and everything that happened in this Cloud. */
  export let notes: CloudNotification[];
  export let activity: CloudActivityEntry[];
  export let me: string;
  export let onremove: (note: CloudNotification) => void;
  export let onopen: (note: CloudNotification) => void;

  const WHAT: Record<string, [IconName, string]> = {
    'file.uploaded': ['upload', tx('Added {name}')],
    'wireless.uploaded': ['phone', tx('{name} came from a phone')],
    'request.submitted': ['inbox', tx('{name} was sent to you')],
    'file.copied': ['copy', tx('Copied {name}')],
    'file.version': ['versions', tx('New version of {name}')],
    'file.version.restore': ['undo', tx('Put back an older version of {name}')],
    'file.comment': ['comment', tx('Comment on {name}')],
    'folder.created': ['folder-plus', tx('New folder {name}')],
    'item.deleted': ['trash', tx('Deleted {name}')],
    'share.link': ['link', tx('Turned on the link of {name}')],
    'share.person': ['people', tx('Shared {name}')],
    'share.mailed': ['mail', tx('Emailed the link of {name}')],
    'request.created': ['inbox', tx('Asked for files: {name}')],
    'key.created': ['key', tx('Made a key for programs')]
  };
  $: days = activity.reduce<{ day: string; list: CloudActivityEntry[] }[]>((all, a) => {
    const day = a.createdAt.slice(0, 10);
    const last = all[all.length - 1];
    if (last?.day === day) last.list.push(a);
    else all.push({ day, list: [a] });
    return all;
  }, []);
  const today = new Date().toISOString().slice(0, 10);
</script>

{#if notes.length}
  <section>
    <h2>{$t('For you')}</h2>
    <ul class="cl-card">
      {#each notes as n (n.id)}
        <li class="cl-row note">
          <i class:new={!n.isRead}>{#if !n.isRead}<span class="sr-only">{$t('New')}</span>{/if}</i>
          <button type="button" class="grow say" disabled={!n.itemHash} on:click={() => onopen(n)}>{$t(n.body)}<small>{$ago(n.createdAt)}</small></button>
          <button type="button" class="off" aria-label={$t('Delete this message')} on:click={() => onremove(n)}><Icon name="close" size={18} /></button>
        </li>
      {/each}
    </ul>
  </section>
{/if}
{#each days as d (d.day)}
  <section>
    <h2>{d.day === today ? $t('Today') : $date(d.day)}</h2>
    <ul class="cl-card">
      {#each d.list as a (a.id)}
        {@const [icon, text] = WHAT[a.action] ?? ['info', '{name}']}
        <li class="cl-row cl-row--icon"><Icon name={icon} /><span class="grow">{$t(text, { name: a.itemName })}<small>{#if a.actorName && a.actorName !== me}{a.actorName} · {/if}{$ago(a.createdAt)}</small></span></li>
      {/each}
    </ul>
  </section>
{/each}

<style>
  section { display: grid; gap: 0.6rem; }
  h2 { padding-inline: 0.25rem; }
  .note { --inset: 2.2rem; padding: 0; gap: 0; }
  .note i { flex: none; width: 0.6rem; height: 0.6rem; margin-inline: 0.85rem 0.75rem; border-radius: 50%; }
  .note i.new { background: var(--deep); }
  .say { padding: 0.65rem 0; border: 0; background: none; text-align: start; font-size: inherit; line-height: inherit; }
  .say:disabled { cursor: default; color: inherit; }
  .off { flex: none; display: grid; place-items: center; align-self: stretch; width: 3rem; padding: 0; border: 0; background: none; color: var(--muted); }
</style>
