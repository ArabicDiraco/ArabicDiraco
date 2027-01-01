<script lang="ts">
  import type { CloudFileRequest } from '$lib/server/cloudDropbox';
  import { date, l, t } from '$lib/i18n';
  import { call } from './act';
  import Icon from './Icon.svelte';
  import LinkBox from './LinkBox.svelte';
  import Sheet from './Sheet.svelte';

  /** One page where others send files: its link, and turning it off. */
  export let request: CloudFileRequest;
  export let onchange: (message?: string) => Promise<void>;
  export let onclose: () => void;

  let error = '';
  let busy = false;

  async function go(method: string, path: string, body?: unknown, message?: string) {
    busy = true;
    const said = await call(method, path, body);
    if (said.ok) await onchange(message);
    busy = false;
    error = said.error;
    return said.ok;
  }
</script>

<Sheet title={request.title} {onclose}>
  {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
  {#if request.closed}<p class="cl-fine">{$t(request.closed)}</p>{:else}<div class="cl-card"><LinkBox url={request.url} name={request.title} /></div>{/if}
  <div class="cl-card">
    <label class="cl-row cl-row--icon"><Icon name="inbox" /><span class="grow">{$t('Open for files')}{#if request.deadline}<small>{$t('Last day {day}', { day: $date(request.deadline) })}</small>{/if}</span>
      <input type="checkbox" role="switch" class="cl-switch" checked={request.active} disabled={busy} on:change={(e) => go('PATCH', '/requests', { hash: request.hash, active: e.currentTarget.checked })} />
    </label>
    <a class="cl-row cl-row--icon" href={$l(request.folderHash === '0' ? '/cloud' : `/cloud?folder=${request.folderHash}`)}>
      <Icon name="folder" /><span class="grow" dir="auto">{request.folderName || $t('Files')}<small>{request.uploadsCount ? $t('{n} files came in', { n: request.uploadsCount }) : $t('Nothing came in yet')}</small></span><Icon name="next" size={20} />
    </a>
    {#if request.hasPassword}<div class="cl-row cl-row--icon"><Icon name="lock" /><span class="grow">{$t('People need the password')}</span></div>{/if}
    <button type="button" class="cl-row cl-row--icon cl-row--bad" disabled={busy} on:click={async () => (await go('DELETE', `/requests?hash=${request.hash}`, undefined, $t('The page is gone. What came in stays in your folder.'))) && onclose()}>
      <Icon name="trash" /><span class="grow">{$t('Delete this page')}</span>
    </button>
  </div>
</Sheet>
