<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  /** Everything you can add, for the + on a phone. */
  export let doors = { phone: true, requests: true };
  /** Whether there can be a folder here. */
  export let folders = true;
  export let onpick: (what: 'photos' | 'camera' | 'files' | 'directory') => void;
  export let ondo: (what: 'folder' | 'ask' | 'phone') => void;
  export let onclose: () => void;

  let finger = true;
  onMount(() => { finger = matchMedia('(pointer: coarse)').matches; });
</script>

<Sheet title={$t('Add')} {onclose}>
  <div class="cl-card">
    <button type="button" class="cl-row cl-row--icon" on:click={() => onpick('photos')}><Icon name="photo" /><span class="grow">{$t('Photos and videos')}</span></button>
    {#if finger}<button type="button" class="cl-row cl-row--icon" on:click={() => onpick('camera')}><Icon name="camera" /><span class="grow">{$t('Take a photo')}</span></button>{/if}
    <button type="button" class="cl-row cl-row--icon" on:click={() => onpick('files')}><Icon name="file" /><span class="grow">{$t('Files')}</span></button>
    {#if !finger}<button type="button" class="cl-row cl-row--icon" on:click={() => onpick('directory')}><Icon name="folder" /><span class="grow">{$t('A whole folder')}</span></button>{/if}
  </div>
  <div class="cl-card">
    {#if folders}<button type="button" class="cl-row cl-row--icon" on:click={() => ondo('folder')}><Icon name="folder-plus" /><span class="grow">{$t('New folder')}</span></button>{/if}
    {#if doors.requests}<button type="button" class="cl-row cl-row--icon" on:click={() => ondo('ask')}><Icon name="inbox" /><span class="grow">{$t('Ask others for files')}</span></button>{/if}
    {#if doors.phone}<button type="button" class="cl-row cl-row--icon" on:click={() => ondo('phone')}><Icon name="qr" /><span class="grow">{$t('From another phone')}</span></button>{/if}
  </div>
</Sheet>
