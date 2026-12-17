<script lang="ts">
  import { page } from '$app/state';
  import { tone } from '$lib/format';
  import { statusLabel, type Lang } from '$lib/i18n';

  let { value }: { value: string | null | undefined } = $props();
  const t = $derived(tone(value ?? ''));
</script>

<span class="ad-chip" class:ad-chip--ok={t === 'ok'} class:ad-chip--warn={t === 'warn'} class:ad-chip--bad={t === 'bad'}>
  {statusLabel(value, (page.data.lang ?? 'en') as Lang)}
</span>
