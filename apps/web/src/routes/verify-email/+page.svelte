<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import PageBand from '$components/brand/PageBand.svelte';

  export let data;
</script>

<SeoHead title="Verify Email - Arabic Diraco" description="Verify your Arabic Diraco account email." noIndex={true} />

<PageBand title={data.status === 'success' ? 'Email verified' : 'Verification failed'} narrow />

<div class="ad-main ad-main--narrow">
  {#if data.status === 'success'}
    <div class="ad-alert ad-alert--success" role="status">{data.message}</div>
    <div class="ad-actions">
      <a href="/login" class="ad-btn">Sign in</a>
    </div>
  {:else}
    <div class="ad-alert ad-alert--error" role="alert">{data.message}</div>
    <div class="ad-actions">
      <a href="/" class="ad-btn ad-btn--outline">Back to home</a>
    </div>
  {/if}
</div>
